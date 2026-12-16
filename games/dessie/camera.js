/* Shared, opt-in camera calls for the game rooms. The game state and private screens
   never enter this module; Supabase carries WebRTC signalling only. */
(function (root, factory) {
  var script = root && root.document && root.document.currentScript;
  var api = factory(script && script.src || "");
  if (typeof module === "object" && module.exports) { module.exports = api; }
  if (root) { root.DessieCamera = api; }
}(typeof window !== "undefined" ? window : null, function (scriptURL) {
  "use strict";
  function cleanName(value) { return String(value || "Guest").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 80) || "Guest"; }
  function safeID(value) { return typeof value === "string" && /^[A-Za-z0-9_-]{1,100}$/.test(value); }
  function stopTracks(stream) { if (stream && stream.getTracks) { stream.getTracks().forEach(function (track) { try { track.stop(); } catch (e) {} }); } }
  function permissionError(error, microphone) {
    if (error && /^(NotAllowedError|PermissionDeniedError|SecurityError)$/.test(error.name)) { return new Error("Camera or microphone permission was blocked. Allow this site in your browser's address-bar settings, then try again."); }
    return new Error(microphone ? "Couldn't start your microphone. Check its connection and whether another app is using it." : "Couldn't start your camera. Check its connection and try again.");
  }
  function create(options) {
    options = options || {};
    var win = options.window || (typeof window !== "undefined" ? window : null);
    var doc = options.document || win && win.document;
    if (!win) { throw new Error("A browser is needed for camera calls."); }
    var config = options.config || {}, id = String(options.myId || "camera_" + Math.random().toString(36).slice(2));
    if (!safeID(id)) { throw new Error("Invalid camera participant ID."); }
    var prefix = String(options.channelPrefix || "vid_");
    if (!/^[A-Za-z0-9_-]{1,100}$/.test(prefix)) { throw new Error("Invalid camera channel prefix."); }
    var ui = options.ui !== false, splitLayout = options.layout !== false;
    var epoch = 0, destroyed = false, client = null, starting = null, listeners = [], subscriptionTimer = null;
    var interval = null, levelTimer = null, audioContext = null, analysers = {}, resizeHandler, oldScroll = null, observer = null;
    var pendingSubscription = null, relayAbort = null, relayTimer = null, cancelRelay = null;
    var V = { on: false, pending: false, local: null, peers: {}, chan: null, code: null, name: "", ice: [], el: null, stage: null, mic: true, cam: true, status: "off", remoteCount: 0, remotePriority: options.remotePriority === true };
    function current(stamp) { return !destroyed && epoch === stamp; }
    function notify() { listeners.slice().forEach(function (fn) { try { fn(V.on, V); } catch (e) {} }); }
    function toast(message) { if (options.toast) { options.toast(message); } }
    function injectCSS() {
      if (!ui || !doc || !doc.head || doc.getElementById("dessie-camera-css") || doc.querySelector && doc.querySelector('link[href*="camera.css"]')) { return; }
      var link = doc.createElement("link"); link.id = "dessie-camera-css"; link.rel = "stylesheet";
      link.href = options.cssURL || (scriptURL ? new win.URL("camera.css?v=remote-cams-1", scriptURL).href : "camera.css?v=remote-cams-1");
      doc.head.appendChild(link);
    }
    function send(payload) {
      if (!V.chan || !V.on) { return; }
      try { var result = V.chan.send({ type: "broadcast", event: "sig", payload: payload }); if (result && result.catch) { result.catch(function () {}); } } catch (e) {}
    }
    function status(peerID, text) {
      var P = V.peers[peerID]; if (P) { P.status = text; }
      if (!V.el) { return; }
      var tile = tileFor(peerID), label = tile && tile.querySelector(".st");
      if (label) { label.textContent = text; label.hidden = !text; }
    }
    function tileFor(peerID) {
      if (!V.el || !safeID(peerID)) { return null; }
      return V.el.querySelector('[data-id="' + peerID + '"]');
    }
    function count() {
      var previous = V.remoteCount; V.remoteCount = Object.keys(V.peers).length;
      if (!V.el) { if (previous !== V.remoteCount) { notify(); } return; }
      var box = V.el.querySelector(".vtiles"), n = box.querySelectorAll(".vt:not(.me)").length;
      V.el.setAttribute("data-remote-count", String(n)); V.el.setAttribute("data-remote-priority", String(V.remotePriority));
      V.el.classList.toggle("dc-remote-active", V.remotePriority && n > 0);
      var me = box.querySelector(".vt.me");
      if (V.remotePriority) {
        var width = V.el.getBoundingClientRect ? V.el.getBoundingClientRect().width : V.el.clientWidth;
        var stack = !!(width > 0 && width <= 480 && n <= 3), columns = n <= 1 || stack ? 1 : n <= 4 ? 2 : n <= 9 ? 3 : 4;
        V.el.classList.toggle("dc-remote-stack", stack && n > 0); box.classList.remove("pip"); box.style.setProperty("--vc", columns);
        if (me) { me.hidden = n > 0; me.setAttribute("aria-hidden", String(n > 0)); }
        if (previous !== V.remoteCount) { notify(); }
        return;
      }
      var portrait = win.matchMedia ? win.matchMedia("(orientation:portrait)").matches : false;
      var cols = n <= 1 ? 1 : portrait ? (n <= 4 ? 2 : 3) : (n <= 2 ? 1 : n <= 6 ? 2 : 3);
      var spare = cols * Math.ceil(n / cols) > n;
      box.classList.toggle("pip", n > 0 && !spare); box.style.setProperty("--vc", cols);
      if (me) { if (spare) { box.appendChild(me); } else { box.prepend(me); } }
      if (previous !== V.remoteCount) { notify(); }
    }
    function needTap() {
      if (!V.el || V.el.querySelector(".vsound")) { return; }
      var button = doc.createElement("button"); button.type = "button"; button.className = "vsound"; button.textContent = "Tap to hear everyone";
      button.onclick = function () {
        V.el.querySelectorAll("video").forEach(function (video) { try { var p = video.play(); if (p && p.catch) { p.catch(function () {}); } } catch (e) {} });
        if (audioContext && audioContext.resume) { audioContext.resume(); } button.remove();
      };
      V.el.insertBefore(button, V.el.querySelector(".vctl"));
    }
    function unwatch(peerID) {
      var item = analysers[peerID]; if (!item) { return; }
      try { item.source.disconnect(); item.node.disconnect(); } catch (e) {} delete analysers[peerID];
    }
    function watch(peerID, stream) {
      unwatch(peerID);
      if (!audioContext || !stream || !stream.getAudioTracks().length) { return; }
      try { var source = audioContext.createMediaStreamSource(stream), node = audioContext.createAnalyser(); node.fftSize = 256; source.connect(node); analysers[peerID] = { source: source, node: node, data: new Uint8Array(node.frequencyBinCount) }; } catch (e) {}
    }
    function levels() {
      if (!ui) { return; }
      try { var AC = win.AudioContext || win.webkitAudioContext; if (AC) { audioContext = new AC(); } } catch (e) { return; }
      if (!audioContext) { return; }
      watch(id, V.local);
      levelTimer = win.setInterval(function () {
        Object.keys(analysers).forEach(function (peerID) {
          var item = analysers[peerID], total = 0; item.node.getByteFrequencyData(item.data);
          for (var i = 0; i < item.data.length; i++) { total += item.data[i]; }
          var tile = tileFor(peerID); if (tile) { tile.classList.toggle("talk", total / item.data.length > 18 && (peerID !== id || V.mic)); }
        });
      }, 200);
    }
    function tile(peerID, name, stream, me) {
      if (!V.el) { count(); return; }
      var el = tileFor(peerID);
      if (!el) {
        el = doc.createElement("div"); el.className = "vt" + (me ? " me" : ""); el.dataset.id = peerID;
        var video = doc.createElement("video"); video.autoplay = true; video.playsInline = true; video.muted = !!me;
        var label = doc.createElement("span"); label.className = "nm";
        var state = doc.createElement("span"); state.className = "st"; state.hidden = true;
        el.appendChild(video); el.appendChild(label); el.appendChild(state);
        var tiles = V.el.querySelector(".vtiles"); if (me) { tiles.prepend(el); } else { tiles.appendChild(el); }
      }
      el.dataset.initial = cleanName(name).charAt(0).toUpperCase(); el.querySelector(".nm").textContent = cleanName(name) + (me ? " (you)" : "");
      if (stream) {
        var v = el.querySelector("video");
        if (v.srcObject !== stream) { v.srcObject = stream; try { var play = v.play(); if (play && play.catch) { play.catch(needTap); } } catch (e) { needTap(); } }
        function trackState() { if (el.parentNode) { el.classList.toggle("off", !stream.getVideoTracks().some(function (track) { return track.readyState !== "ended" && track.enabled !== false && !track.muted; })); } }
        trackState(); if (!me) { watch(peerID, stream); }
      }
      count();
    }
    function split(on) {
      if (!ui || !splitLayout || !doc || !doc.body) { return; }
      var body = doc.body;
      if (on) {
        if (V.stage) { return; }
        var outer = doc.createElement("div"), inner = doc.createElement("div"); outer.id = "po-stage"; inner.id = "po-scroll"; outer.appendChild(inner);
        function skip(node) { return node.nodeType !== 1 || /^(SCRIPT|STYLE|LINK|META|TITLE)$/.test(node.tagName) || node === V.el || node.id === "po-stage" || node.classList.contains("po-net"); }
        var y = win.scrollY || 0; Array.from(body.childNodes).forEach(function (node) { if (!skip(node) || node.nodeType === 3) { inner.appendChild(node); } });
        body.prepend(outer); V.stage = outer; inner.scrollTop = y;
        if (win.MutationObserver) { observer = new win.MutationObserver(function (mutations) { mutations.forEach(function (mutation) { mutation.addedNodes.forEach(function (node) { if (!skip(node)) { inner.appendChild(node); } }); }); }); observer.observe(body, { childList: true }); }
        oldScroll = win.scrollTo;
        win.scrollTo = function (x, y2) { if (V.stage) { if (typeof x === "object") { inner.scrollTo(x); } else { inner.scrollTo(x || 0, y2 || 0); } } else if (oldScroll) { oldScroll.apply(win, arguments); } };
      } else if (V.stage) {
        if (observer) { observer.disconnect(); observer = null; }
        var content = V.stage.firstChild; Array.from(content.childNodes).forEach(function (node) { body.insertBefore(node, V.stage); }); V.stage.remove(); V.stage = null;
        if (oldScroll) { win.scrollTo = oldScroll; oldScroll = null; }
      }
      if (options.onLayout) { options.onLayout(on, V); }
    }
    function controls() {
      if (!ui) { return; }
      var el = doc.createElement("div"); el.className = "vbar" + (!splitLayout ? " dc-inline" : ""); el.setAttribute("role", "region"); el.setAttribute("aria-label", "Camera call");
      el.innerHTML = '<div class="vtiles"></div><div class="vctl"><button type="button" data-a="mic" aria-label="Mute microphone" title="Mute microphone">Mic on</button><button type="button" data-a="cam" aria-label="Turn camera off" title="Turn camera off">Camera on</button><button type="button" data-a="min" aria-label="Hide faces" title="Hide faces">Hide faces</button><button type="button" data-a="leave" class="red" aria-label="Leave camera call" title="Leave camera call">Leave call</button></div>';
      el.querySelector(".vctl").onclick = function (event) {
        var button = event.target.closest("button"); if (!button) { return; }
        var action = button.dataset.a;
        if (action === "mic") { V.setMicrophone(!V.mic); }
        if (action === "cam") { V.setCamera(!V.cam); }
        if (action === "min") { var hidden = el.classList.toggle("dc-minimized"); if (splitLayout) { doc.body.classList.toggle("vmin", hidden); } button.textContent = hidden ? "Show faces" : "Hide faces"; button.setAttribute("aria-label", button.textContent); }
        if (action === "leave") { V.stop(); }
      };
      (options.mount || doc.body).appendChild(el); V.el = el; split(true);
    }
    function buttonState() {
      if (!V.el) { return; }
      [["mic", V.mic, "Mic on", "Mic off", "Mute microphone", "Unmute microphone"], ["cam", V.cam, "Camera on", "Camera off", "Turn camera off", "Turn camera on"]].forEach(function (item) {
        var button = V.el.querySelector('[data-a="' + item[0] + '"]'); button.textContent = item[1] ? item[2] : item[3]; button.classList.toggle("off", !item[1]); button.setAttribute("aria-label", item[1] ? item[4] : item[5]); button.setAttribute("aria-pressed", String(item[1]));
        if (item[0] === "cam") { button.disabled = !V.local || !V.local.getVideoTracks().length; }
      });
      var me = tileFor(id); if (me) { me.classList.toggle("off", !V.cam); }
    }
    function drop(peerID) {
      var P = V.peers[peerID]; if (P) { if (P.retry) { win.clearTimeout(P.retry); } P.pc.ontrack = P.pc.onicecandidate = P.pc.onconnectionstatechange = null; stopTracks(P.stream); try { P.pc.close(); } catch (e) {} delete V.peers[peerID]; }
      unwatch(peerID); var el = tileFor(peerID); if (el) { el.remove(); } count();
    }
    function peer(peerID, name, stamp) {
      var P = V.peers[peerID]; if (P) { if (name) { P.name = cleanName(name); tile(peerID, P.name, P.stream, false); } return P; }
      if (Object.keys(V.peers).length >= (options.maxPeers || 16)) { return null; }
      var pc = new win.RTCPeerConnection({ iceServers: V.ice });
      P = { pc: pc, name: cleanName(name), candidates: [], stream: null, making: false, ignoreOffer: false, retries: 0, retry: null };
      V.peers[peerID] = P; V.local.getTracks().forEach(function (track) { pc.addTrack(track, V.local); });
      pc.onicecandidate = function (event) { if (current(stamp) && V.on && event.candidate) { send({ t: "ice", from: id, to: peerID, c: event.candidate.toJSON ? event.candidate.toJSON() : event.candidate }); } };
      pc.ontrack = function (event) {
        if (!current(stamp) || !V.on || V.peers[peerID] !== P) { return; }
        if (event.streams && event.streams[0]) { P.stream = event.streams[0]; }
        else { if (!P.stream) { P.stream = new win.MediaStream(); } if (event.track && P.stream.addTrack) { P.stream.addTrack(event.track); } }
        tile(peerID, P.name, P.stream, false);
      };
      pc.onconnectionstatechange = function () {
        if (!current(stamp) || !V.on || V.peers[peerID] !== P) { return; }
        var state = pc.connectionState;
        if (state === "connected") { P.retries = 0; status(peerID, ""); }
        else if (state === "failed") { status(peerID, "Camera connection interrupted. Retrying…"); V._restart(peerID); }
        else if (state === "disconnected") { status(peerID, "Reconnecting…"); if (P.retry) { win.clearTimeout(P.retry); } P.retry = win.setTimeout(function () { if (current(stamp) && V.peers[peerID] === P && pc.connectionState === "disconnected") { V._restart(peerID); } }, 4000); }
        else { status(peerID, "Connecting…"); }
      };
      tile(peerID, P.name, null, false); status(peerID, "Connecting…"); return P;
    }
    async function offer(peerID, restart) {
      var P = V.peers[peerID], stamp = epoch; if (!V.on || !P || P.making) { return; } P.making = true;
      try { var description = await P.pc.createOffer({ iceRestart: !!restart }); if (!current(stamp) || !V.on || V.peers[peerID] !== P) { return; } await P.pc.setLocalDescription(description); if (current(stamp) && V.on && V.peers[peerID] === P) { send({ t: "offer", from: id, to: peerID, name: V.name, sdp: P.pc.localDescription }); } } catch (e) { status(peerID, "Camera negotiation failed. Leave and rejoin the call to try again."); }
      finally { P.making = false; }
    }
    async function flush(P) { var queued = P.candidates.splice(0); for (var i = 0; i < queued.length; i++) { try { await P.pc.addIceCandidate(queued[i]); } catch (e) {} } }
    V._sig = async function (payload) {
      if (!V.on || !payload || !safeID(payload.from) || payload.from === id || payload.to && payload.to !== id) { return; }
      var from = payload.from, stamp = epoch, P;
      try {
        if (payload.t === "bye") { drop(from); return; }
        if (payload.t === "hello") { send({ t: "here", from: id, to: from, name: V.name }); if (V.peers[from]) { drop(from); } P = peer(from, payload.name, stamp); if (P && id < from) { offer(from, false); } return; }
        if (payload.t === "here") { P = peer(from, payload.name, stamp); if (P && id < from) { offer(from, false); } return; }
        if (payload.t === "restart") { if (V.peers[from]) { offer(from, true); } return; }
        if (["offer", "answer", "ice"].indexOf(payload.t) < 0) { return; }
        P = peer(from, payload.name, stamp); if (!P) { return; }
        var pc = P.pc;
        if (payload.t === "offer" && payload.sdp && payload.sdp.type === "offer") {
          var collision = P.making || pc.signalingState !== "stable"; P.ignoreOffer = collision && id < from;
          if (P.ignoreOffer) { return; }
          if (collision) { await pc.setLocalDescription({ type: "rollback" }); }
          if (!current(stamp) || !V.on || V.peers[from] !== P) { return; }
          await pc.setRemoteDescription(payload.sdp); if (!current(stamp) || !V.on || V.peers[from] !== P) { return; }
          var answer = await pc.createAnswer(); if (!current(stamp) || !V.on || V.peers[from] !== P) { return; }
          await pc.setLocalDescription(answer); if (!current(stamp) || !V.on || V.peers[from] !== P) { return; }
          send({ t: "answer", from: id, to: from, sdp: pc.localDescription }); await flush(P);
        } else if (payload.t === "answer" && payload.sdp && pc.signalingState === "have-local-offer") { await pc.setRemoteDescription(payload.sdp); if (current(stamp) && V.on && V.peers[from] === P) { P.ignoreOffer = false; await flush(P); } }
        else if (payload.t === "ice" && payload.c && !P.ignoreOffer) { if (pc.remoteDescription && pc.remoteDescription.type) { await pc.addIceCandidate(payload.c); } else if (P.candidates.length < 256) { P.candidates.push(payload.c); } }
      } catch (e) { if (current(stamp) && V.on) { status(from, "Connecting cameras…"); } }
    };
    V._restart = function (peerID) {
      var P = V.peers[peerID]; if (!V.on || !P) { return; }
      if (++P.retries > 3) { status(peerID, "The camera couldn't connect on this network. You can keep playing."); return; }
      if (id < peerID) { offer(peerID, true); } else { send({ t: "restart", from: id, to: peerID }); }
    };
    V._reconnectAll = function () { if (!V.on) { return; } send({ t: "hello", from: id, name: V.name }); Object.keys(V.peers).forEach(function (peerID) { V.peers[peerID].retries = 0; V._restart(peerID); }); };
    V._checkAll = function () { if (!V.on) { return; } Object.keys(V.peers).forEach(function (peerID) { var state = V.peers[peerID].pc.connectionState; if (state === "failed" || state === "disconnected") { V._restart(peerID); } }); };
    async function iceServers(stamp) {
      var list = [{ urls: ["stun:stun.l.google.com:19302", "stun:stun1.l.google.com:19302"] }];
      if (Array.isArray(config.iceServers)) { list = list.concat(config.iceServers); }
      if (config.relayUrl && win.fetch) {
        try {
          var abort = win.AbortController ? new win.AbortController() : null, ownTimer = null, cancel;
          relayAbort = abort;
          var timeout = new Promise(function (resolve) { cancel = function () { if (abort) { abort.abort(); } resolve(null); }; cancelRelay = cancel; ownTimer = win.setTimeout(cancel, 4000); relayTimer = ownTimer; });
          var request = win.fetch(config.relayUrl, abort ? { signal: abort.signal } : {}).then(function (response) { if (!response.ok) { return null; } return response.json(); });
          var extra = await Promise.race([request, timeout]); if (Array.isArray(extra) && current(stamp)) { list = list.concat(extra); }
        } catch (e) {} finally { if (ownTimer !== null) { win.clearTimeout(ownTimer); } if (relayTimer === ownTimer) { relayTimer = null; } if (relayAbort === abort) { relayAbort = null; } if (cancelRelay === cancel) { cancelRelay = null; } }
      }
      return list;
    }
    function subscribe(stamp) {
      return new Promise(function (resolve, reject) {
        var done = false;
        function finish(error) { if (done) { return; } done = true; if (subscriptionTimer !== null) { win.clearTimeout(subscriptionTimer); subscriptionTimer = null; } pendingSubscription = null; if (error) { reject(error); } else { resolve(); } }
        pendingSubscription = function () { finish(new Error("Camera connection cancelled.")); };
        subscriptionTimer = win.setTimeout(function () { finish(new Error("Couldn't join the camera call. Check the internet connection and try again.")); }, 10000);
        V.chan.on("broadcast", { event: "sig" }, function (event) { if (current(stamp) && V.on) { V._sig(event.payload); } });
        V.chan.subscribe(function (state) {
          if (!current(stamp)) { return; }
          if (state === "SUBSCRIBED") { if (!done) { finish(); } else if (V.on) { V.status = "connected"; V._reconnectAll(); notify(); } }
          else if (/^(CHANNEL_ERROR|TIMED_OUT|CLOSED)$/.test(state)) { if (!done) { finish(new Error("Couldn't join the camera call. Check the internet connection and try again.")); } else if (V.on) { V.status = "reconnecting"; Object.keys(V.peers).forEach(function (peerID) { status(peerID, "Camera connection interrupted. Reconnecting…"); }); notify(); } }
        });
      });
    }
    V.start = function (value, name) {
      var code = String(value || "").trim().toUpperCase();
      if (destroyed) { return Promise.reject(new Error("This camera call is closed. Open the game again to rejoin.")); }
      if (!/^[A-Z]{4,5}$/.test(code)) { return Promise.reject(new Error("Enter a valid game room code before joining the camera call.")); }
      if ((V.on || V.pending) && V.code === code) { return V.pending ? starting : Promise.resolve(true); }
      if (V.on || V.pending) { V.stop(); }
      var stamp = ++epoch; V.pending = true; V.status = "starting"; V.code = code; V.name = cleanName(name); notify();
      starting = (async function () {
        var stream = null, cameraOK = true;
        try {
          if (!options.getClient) { throw new Error("The camera connection service is unavailable. Refresh the game and try again."); }
          var nextClient = await options.getClient(); if (!current(stamp)) { return false; } client = nextClient;
          if (!client || !client.channel) { throw new Error("The camera connection service is unavailable. Refresh the game and try again."); }
          var media = win.navigator && win.navigator.mediaDevices;
          if (!media || !media.getUserMedia) { throw new Error("This browser can't start camera calls. Open the game in Chrome, Edge or Safari over HTTPS."); }
          var audio = { echoCancellation: true, noiseSuppression: true, autoGainControl: true };
          try { stream = await media.getUserMedia({ video: { width: { ideal: 640 }, height: { ideal: 480 }, facingMode: "user" }, audio: audio }); }
          catch (error) {
            if (!current(stamp)) { return false; }
            if (error && /^(NotAllowedError|PermissionDeniedError|SecurityError)$/.test(error.name)) { throw permissionError(error, false); }
            cameraOK = false;
            try { stream = await media.getUserMedia({ audio: audio }); } catch (micError) { throw permissionError(micError, true); }
          }
          if (!current(stamp)) { stopTracks(stream); return false; }
          if (options.initialMicrophone === false) { stream.getAudioTracks().forEach(function (track) { track.enabled = false; }); }
          V.local = stream; V.ice = await iceServers(stamp);
          if (!current(stamp)) { stopTracks(stream); return false; }
          V.chan = client.channel(prefix + code, { config: { broadcast: { self: false } } });
          await subscribe(stamp); if (!current(stamp)) { stopTracks(stream); return false; }
          V.on = true; V.pending = false; V.status = "connected"; V.mic = options.initialMicrophone !== false; V.cam = cameraOK && !!stream.getVideoTracks().length;
          injectCSS(); controls(); tile(id, V.name, stream, true); buttonState(); levels();
          if (ui && splitLayout) { doc.body.classList.add("has-video"); }
          interval = win.setInterval(V._checkAll, 8000); send({ t: "hello", from: id, name: V.name });
          if (!cameraOK) { toast("No camera available. You joined with your microphone only."); }
          notify(); return true;
        } catch (error) {
          if (!current(stamp)) { stopTracks(stream); return false; }
          V.stop(); throw error;
        } finally { if (current(stamp)) { starting = null; } }
      }());
      return starting;
    };
    V.stop = function () {
      var changed = V.on || V.pending || V.local || V.chan;
      if (V.on) { send({ t: "bye", from: id }); }
      epoch++; V.on = false; V.pending = false; V.status = "off"; starting = null;
      if (pendingSubscription) { pendingSubscription(); pendingSubscription = null; }
      if (subscriptionTimer !== null) { win.clearTimeout(subscriptionTimer); subscriptionTimer = null; }
      if (relayAbort) { relayAbort.abort(); relayAbort = null; }
      if (cancelRelay) { cancelRelay(); cancelRelay = null; }
      if (relayTimer !== null) { win.clearTimeout(relayTimer); relayTimer = null; }
      Object.keys(V.peers).forEach(drop); stopTracks(V.local); V.local = null;
      if (V.chan && client) { try { var removal = client.removeChannel(V.chan); if (removal && removal.catch) { removal.catch(function () {}); } } catch (e) {} }
      V.chan = null; V.code = null; if (interval !== null) { win.clearInterval(interval); interval = null; } if (levelTimer !== null) { win.clearInterval(levelTimer); levelTimer = null; }
      Object.keys(analysers).forEach(unwatch); if (audioContext) { try { var close = audioContext.close(); if (close && close.catch) { close.catch(function () {}); } } catch (e) {} audioContext = null; }
      split(false); if (V.el) { V.el.querySelectorAll("video").forEach(function (video) { video.srcObject = null; }); V.el.remove(); V.el = null; }
      if (ui && splitLayout) { doc.body.classList.remove("has-video", "vmin"); }
      if (changed) { notify(); }
    };
    V.toggle = async function (code, name) { if (V.on || V.pending) { V.stop(); return false; } try { return await V.start(code, name); } catch (error) { toast(error.message || String(error)); return false; } };
    V.onChange = function (fn) { if (typeof fn === "function") { listeners.push(fn); } return function () { listeners = listeners.filter(function (item) { return item !== fn; }); }; };
    V.setName = function (name) { V.name = cleanName(name); if (V.on) { tile(id, V.name, V.local, true); send({ t: "here", from: id, name: V.name }); notify(); } };
    V.setMicrophone = function (on) { V.mic = !!on; if (V.local) { V.local.getAudioTracks().forEach(function (track) { track.enabled = V.mic; }); } buttonState(); notify(); };
    V.setCamera = function (on) { V.cam = !!on && !!(V.local && V.local.getVideoTracks().length); if (V.local) { V.local.getVideoTracks().forEach(function (track) { track.enabled = V.cam; }); } buttonState(); notify(); };
    V.videoButtonHTML = function () { return '<button class="po-vbtn' + (V.on ? ' on' : '') + '" id="po-video" type="button">' + (V.pending ? 'Cancel camera connection' : V.on ? 'Leave camera call' : 'Join camera call') + '</button>'; };
    V.wireVideoButton = function (room, getName) { if (!doc) { return; } var button = doc.getElementById("po-video"); if (!button) { return; } button.onclick = function () { V.toggle(room.code, getName()); }; };
    V.onChange(function () { if (!doc) { return; } var button = doc.getElementById("po-video"); if (button) { button.classList.toggle("on", V.on); button.textContent = V.pending ? "Cancel camera connection" : V.on ? "Leave camera call" : "Join camera call"; } });
    function pagehide() { V.stop(); }
    function online() { V._reconnectAll(); }
    function visible() { if (!doc.hidden) { V._checkAll(); } }
    resizeHandler = count;
    if (win.addEventListener) { win.addEventListener("pagehide", pagehide); win.addEventListener("online", online); win.addEventListener("resize", resizeHandler); }
    if (doc && doc.addEventListener) { doc.addEventListener("visibilitychange", visible); }
    V.destroy = function () { V.stop(); destroyed = true; listeners = []; if (win.removeEventListener) { win.removeEventListener("pagehide", pagehide); win.removeEventListener("online", online); win.removeEventListener("resize", resizeHandler); } if (doc && doc.removeEventListener) { doc.removeEventListener("visibilitychange", visible); } };
    return V;
  }
  return { create: create };
}));

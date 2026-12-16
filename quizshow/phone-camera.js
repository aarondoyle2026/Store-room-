/* An optional camera call beside the phone controls. It never joins or controls the game. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.BuzzerPhoneCamera = api; api.instance = api.mount(root); }
}(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  function valid(state) { return !!(state && state.joined === true && !state.editing && /^[A-Z]{4}$/.test(state.code || "") && /^[A-Za-z0-9_-]{1,90}$/.test(state.id || "")); }
  function displayName(state) { return String(state.name || "Player").replace(/[\u0000-\u001f\u007f]/g, "").trim().slice(0, 60) + "'s phone"; }
  function mount(win) {
    var doc = win.document, $ = function (id) { return doc.getElementById(id); };
    var shell = $("phone-play-shell"), app = $("app"), panel = $("phone-camera"), button = $("phone-camera-join"), message = $("phone-camera-status"), target = $("phone-camera-mount");
    if (!shell || !app || !panel || !button || !message || !target) { return null; }
    var participantSuffix = Math.random().toString(36).slice(2, 10);
    var state = {}, identity = "", call = null, client = null, pendingClient = null, cancelClientLoad = null, generation = 0, pageActive = true, destroyed = false;
    function status(text) { message.textContent = text; }
    function layout() {
      var buzzer = $("bz"), beside = !panel.hidden && !!buzzer && buzzer.parentNode === app;
      shell.classList.toggle("pc-beside", beside); shell.classList.toggle("pc-call-row", !panel.hidden && !beside);
      if (beside) {
        var children = Array.prototype.slice.call(app.children).filter(function (node) { return !node.hidden && !(node.classList && node.classList.contains("hidden")); });
        panel.style.gridRow = String(children.indexOf(buzzer) + 1);
      } else { panel.style.gridRow = panel.hidden ? "" : "2"; }
    }
    function paint() {
      panel.hidden = !pageActive || !valid(state) || destroyed;
      var pending = !!(call && call.pending), on = !!(call && call.on);
      button.hidden = on; button.disabled = panel.hidden;
      button.textContent = pending ? "Cancel camera request" : "Join cameras";
      button.setAttribute("aria-expanded", String(pending || on));
      panel.classList.toggle("pc-connected", on); panel.classList.toggle("pc-pending", pending);
      layout();
    }
    function releaseClient() {
      if (cancelClientLoad) { var cancel = cancelClientLoad; cancelClientLoad = null; cancel(); }
      pendingClient = null;
      if (client) {
        try { var removal = client.removeAllChannels(); if (removal && removal.catch) { removal.catch(function () {}); } } catch (e) {}
        try { client.realtime.disconnect(); } catch (e) {}
        try { client.auth.stopAutoRefresh(); } catch (e) {}
        client = null;
      }
    }
    function closeCall() {
      generation++;
      var previous = call; call = null;
      if (previous) { previous.destroy(); }
      releaseClient(); paint();
    }
    function getClient() {
      if (client) { return Promise.resolve(client); }
      if (pendingClient) { return pendingClient; }
      var stamp = generation;
      var request = new Promise(function (resolve, reject) {
        var cfg = win.HB_ONLINE || {}, script = null, timeout = null, done = false;
        function finish(error) {
          if (done) { return; } done = true;
          if (timeout !== null) { win.clearTimeout(timeout); }
          cancelClientLoad = null;
          if (script) { script.onload = script.onerror = null; if (error && script.parentNode) { script.parentNode.removeChild(script); } }
          if (error) { reject(error); return; }
          if (destroyed || stamp !== generation) { reject(new Error("Camera request cancelled.")); return; }
          try { client = win.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } }); resolve(client); }
          catch (e) { reject(new Error("Couldn't connect the cameras. Try again.")); }
        }
        cancelClientLoad = function () { finish(new Error("Camera request cancelled.")); };
        if (!cfg.url || !cfg.key) { finish(new Error("The camera connection is not configured.")); return; }
        if (win.supabase && win.supabase.createClient) { finish(); return; }
        script = doc.createElement("script");
        script.src = "../games/dessie/vendor/supabase-2.45.4.min.js";
        timeout = win.setTimeout(function () { finish(new Error("The camera connection timed out. Try again.")); }, 10000);
        script.onload = function () { finish(win.supabase && win.supabase.createClient ? null : new Error("Couldn't load the camera connection. Try again.")); };
        script.onerror = function () { finish(new Error("Couldn't load the camera connection. Try again.")); };
        doc.head.appendChild(script);
      });
      var tracked = request.then(function (value) { if (pendingClient === tracked) { pendingClient = null; } return value; }, function (error) { if (pendingClient === tracked) { pendingClient = null; } throw error; });
      pendingClient = tracked; return tracked;
    }
    function update(detail) {
      if (destroyed) { return; }
      var next = detail || {}, nextIdentity = valid(next) ? next.code + ":" + next.id : "";
      if (identity !== nextIdentity) { closeCall(); identity = nextIdentity; }
      state = { code: next.code || "", id: next.id || "", name: next.name || "Player", joined: next.joined === true, editing: !!next.editing };
      if (call && (call.on || call.pending) && call.name !== displayName(state)) { call.setName(displayName(state)); }
      if (!call) { status("See the other locations. Mic starts off."); }
      paint();
    }
    button.onclick = function () {
      if (destroyed || !pageActive || !valid(state)) { return; }
      if (call && (call.on || call.pending)) { closeCall(); status("Camera call left. Your buzzer is still ready."); return; }
      if (!win.DessieCamera || !win.DessieCamera.create) { status("Camera controls haven't loaded. Refresh this page and try again."); return; }
      if (call) { closeCall(); }
      var stamp = ++generation, nextCall;
      try {
        nextCall = win.DessieCamera.create({ window: win, document: doc, config: win.HB_ONLINE || {}, getClient: getClient, myId: "phone_" + state.id.slice(0, 70) + "_" + participantSuffix, channelPrefix: "qs_vid_", initialMicrophone: false, layout: false, mount: target,
          toast: function (text) { if (!destroyed && stamp === generation && call === nextCall) { status(text); } }
        });
      } catch (error) { status(error.message || "Couldn't open the camera controls."); return; }
      call = nextCall;
      call.onChange(function (on, current) {
        if (destroyed || stamp !== generation || call !== nextCall) { return; }
        status(current.pending ? "Allow camera access, or cancel." : on ? current.status === "reconnecting" ? "Reconnecting the call…" : current.mic ? "Call joined · Mic on" : "Call joined · Mic off" : "Camera call left. Your buzzer is still ready.");
        paint();
      });
      var result;
      try { result = call.start(state.code, displayName(state)); }
      catch (error) { result = Promise.reject(error); }
      Promise.resolve(result).catch(function (error) {
        if (destroyed || stamp !== generation || call !== nextCall) { return; }
        status(error.message || "Couldn't join the cameras. Your buzzer still works."); paint();
      });
    };
    function stateChanged(event) { update(event.detail); }
    function hide() { pageActive = false; closeCall(); status("Cameras are off. Join again when you're ready."); }
    function show() { pageActive = true; paint(); }
    win.addEventListener("buzzer:state", stateChanged); win.addEventListener("pagehide", hide); win.addEventListener("pageshow", show); win.addEventListener("resize", layout);
    function destroy() {
      if (destroyed) { return; } destroyed = true; closeCall();
      win.removeEventListener("buzzer:state", stateChanged); win.removeEventListener("pagehide", hide); win.removeEventListener("pageshow", show); win.removeEventListener("resize", layout); button.onclick = null;
    }
    if (win.QSP && win.QSP.cameraInfo) { update(win.QSP.cameraInfo()); } else { paint(); }
    return { update: update, destroy: destroy, getCall: function () { return call; } };
  }
  return { mount: mount };
}));

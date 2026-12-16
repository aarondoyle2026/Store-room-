/* Public laptop controls. The room's existing host keeps the game engine and private cards. */
(function (root, factory) {
  var api = factory(root && root.document && root.document.currentScript && root.document.currentScript.src);
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.DessieStageControls = api; api.instance = api.mount(root); }
}(typeof window !== "undefined" ? window : null, function (scriptURL) {
  "use strict";
  var ACTIONS = {
    quiz: { ostart: "Start the quiz", spin: "Spin / show question", next: "Next team / question", pnext: "Next question", pround: "Start next round", pfinal: "Show final scores", show: "Reveal answer", again: "Play again" },
    thirty: { ostart: "Start the game", turnBtn: "Roll / start turn", confirmBtn: "Confirm the move", stealDone: "Finish this turn", again: "Play again" },
    forehead: { ostart: "Start the game", ogo: "Start this round", onext: "Next player", olobby: "Back to lobby" },
    harbour: { lstart: "Start the game", roll: "Roll the dice", endTurn: "End this turn", again: "Play again" },
    shower: { ostart: "Deal the cards", onext: "Next round", oagain: "Play again" },
    spoofer: { ostart: "Deal the cards", ovote: "Time to vote", ocount: "Count votes", onext: "Next round", olobby: "Back to lobby" }
  };
  function validCode(value) { return typeof value === "string" && /^[A-Z]{5}$/.test(value); }
  function integer(value) { return typeof value === "number" && isFinite(value) && value >= 0 && Math.floor(value) === value; }
  function phase(room) {
    var s = room && room.state || {}, g = s.g;
    return String(s.phase || "") + ":" + (g && typeof g === "object" ? String(g.phase || "") : "");
  }
  function version(room) { return integer(room && room.ver) ? room.ver : integer(room && room.state && room.state.ver) ? room.state.ver : 0; }
  function identity(prefix) { return prefix + Math.random().toString(36).slice(2, 10) + Date.now().toString(36); }
  function visible(button) {
    if (!button || button.disabled || button.hidden || typeof button.click !== "function") { return false; }
    if (button.closest && button.closest("[hidden]")) { return false; }
    return !button.getClientRects || button.getClientRects().length > 0;
  }
  function publicActions(game, room, doc, custom) {
    var map = ACTIONS[game] || {}, keys;
    if (custom) {
      try { keys = custom(room) || []; } catch (e) { keys = []; }
      keys = keys.map(function (item) { return typeof item === "string" ? item : item && item.id; });
    } else { keys = Object.keys(map).filter(function (id) { return visible(doc.getElementById(id)); }); }
    return keys.filter(function (id, index) { return Object.prototype.hasOwnProperty.call(map, id) && keys.indexOf(id) === index; }).slice(0, 8).map(function (id) { return { id: id, label: map[id] }; });
  }
  function sdkClient(win) {
    var cfg = win.HB_ONLINE || {};
    if (!cfg.url || !cfg.key) { return Promise.reject(new Error("The shared controls are not configured.")); }
    return new Promise(function (resolve, reject) {
      function ready() {
        if (!win.supabase || !win.supabase.createClient) { reject(new Error("Couldn't load the shared controls.")); return; }
        try { resolve(win.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } })); } catch (e) { reject(e); }
      }
      if (win.supabase && win.supabase.createClient) { ready(); return; }
      var doc = win.document, tag = doc.createElement("script"), done = false;
      var timer = win.setTimeout(function () { finish(new Error("The shared controls timed out. Refresh to retry.")); }, 10000);
      function finish(error) { if (done) { return; } done = true; win.clearTimeout(timer); if (error) { reject(error); } else { ready(); } }
      tag.src = scriptURL ? new win.URL("vendor/supabase-2.45.4.min.js", scriptURL).href : "dessie/vendor/supabase-2.45.4.min.js";
      tag.onload = function () { finish(); }; tag.onerror = function () { finish(new Error("Couldn't load the shared controls.")); }; doc.head.appendChild(tag);
    });
  }
  function releaseClient(client) {
    if (!client) { return; }
    try { var task = client.removeAllChannels(); if (task && task.catch) { task.catch(function () {}); } } catch (e) {}
    try { client.realtime.disconnect(); } catch (e) {}
    try { client.auth.stopAutoRefresh(); } catch (e) {}
  }
  function transport(win, game, getClient) {
    var channel = null, client = null, wanted = "", epoch = 0, dead = false;
    return {
      connect: function (code, receive, status) {
        var self = this; self.stop(); wanted = code; var stamp = epoch;
        if (!validCode(code) || !ACTIONS[game] || dead) { return; }
        Promise.resolve().then(function () { return client || (getClient ? getClient() : sdkClient(win)); }).then(function (next) {
          if (dead || stamp !== epoch) { if (next !== client) { releaseClient(next); } return; }
          client = next;
          channel = client.channel("seanie_stage_" + game + "_" + code, { config: { broadcast: { self: false } } });
          channel.on("broadcast", { event: "control" }, function (event) { if (!dead && stamp === epoch) { receive(event.payload); } });
          channel.subscribe(function (state) { if (!dead && stamp === epoch) { status(state); } });
        }).catch(function () { if (!dead && stamp === epoch) { status("error"); } });
      },
      send: function (payload) {
        if (!channel || dead) { return; }
        try { var task = channel.send({ type: "broadcast", event: "control", payload: payload }); if (task && task.catch) { task.catch(function () {}); } } catch (e) {}
      },
      stop: function () { epoch++; wanted = ""; if (channel && client) { try { var task = client.removeChannel(channel); if (task && task.catch) { task.catch(function () {}); } } catch (e) {} } channel = null; },
      destroy: function () { if (dead) { return; } this.stop(); dead = true; releaseClient(client); client = null; },
      code: function () { return wanted; }
    };
  }
  function attachHost(options) {
    options = options || {}; var win = options.window || window, doc = win.document, game = options.game;
    if (!ACTIONS[game] || typeof options.getRoom !== "function") { return null; }
    var net = transport(win, game, options.getClient), roomCode = "", subscribed = false, dead = false, lastSent = 0, lastSignature = "", busyUntil = 0, busyVersion = -1, busyPhase = "", seen = [], timer, pageActive = true;
    var now = options.now || Date.now;
    function current() { try { var room = options.getRoom(); return room && room.isHost && room.isHost() && validCode(room.code) ? room : null; } catch (e) { return null; } }
    function packet(room) { return { t: "state", game: game, code: room.code, version: version(room), phase: phase(room), actions: publicActions(game, room, doc, options.getActions) }; }
    function announce(force) {
      var room = current(); if (!room || room.code !== roomCode || !subscribed) { return; }
      var out = packet(room), signature = JSON.stringify(out);
      if (force || signature !== lastSignature || now() - lastSent >= 2000) { lastSignature = signature; lastSent = now(); net.send(out); }
    }
    function ack(message, ok, reason) { net.send({ t: "ack", game: game, code: roomCode, source: message.source, nonce: message.nonce, ok: !!ok, reason: reason || "" }); }
    function receive(message) {
      var room = current(); if (!room || !message || message.game !== game || message.code !== roomCode || room.code !== roomCode) { return; }
      if (message.t === "query") { announce(true); return; }
      if (message.t !== "act" || typeof message.nonce !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(message.nonce) || typeof message.source !== "string" || !/^[A-Za-z0-9_-]{1,100}$/.test(message.source)) { return; }
      var duplicate = seen.filter(function (entry) { return entry.source === message.source && entry.nonce === message.nonce; })[0];
      if (duplicate) { ack(message, duplicate.ok, duplicate.reason); return; }
      var available = publicActions(game, room, doc, options.getActions), allowed = available.some(function (item) { return item.id === message.action; });
      var reason = !integer(message.version) || message.version !== version(room) || message.phase !== phase(room) ? "The game has moved on. Try the current control." : !allowed ? "That control is not available now." : now() < busyUntil && version(room) === busyVersion && phase(room) === busyPhase ? "The previous action is still starting." : "";
      if (reason) { ack(message, false, reason); announce(true); return; }
      busyUntil = now() + 500; busyVersion = version(room); busyPhase = phase(room); var entry = { source: message.source, nonce: message.nonce, ok: true, reason: "" }; seen.push(entry); if (seen.length > 128) { seen.shift(); }
      try {
        if (options.execute) { if (options.execute(message.action, room) === false) { throw new Error("Control unavailable"); } }
        else { var button = doc.getElementById(message.action); if (!visible(button)) { throw new Error("Control unavailable"); } button.click(); }
      } catch (e) { entry.ok = false; entry.reason = "Couldn't run that control. Try again on the host's phone."; }
      ack(message, entry.ok, entry.reason); announce(true);
    }
    function sync() {
      if (dead || !pageActive) { return; } var room = current(), code = room ? room.code : "";
      if (code !== roomCode) {
        net.stop(); roomCode = code; subscribed = false; lastSignature = ""; seen = []; busyUntil = 0;
        if (code) { net.connect(code, receive, function (state) { subscribed = state === "SUBSCRIBED"; if (subscribed) { announce(true); } }); }
      }
      announce(false);
    }
    timer = win.setInterval(sync, 500); sync();
    function destroy() { if (dead) { return; } dead = true; win.clearInterval(timer); net.destroy(); win.removeEventListener("pagehide", hide); win.removeEventListener("pageshow", show); }
    function hide() { pageActive = false; net.stop(); roomCode = ""; subscribed = false; }
    function show() { pageActive = true; sync(); }
    win.addEventListener("pagehide", hide); win.addEventListener("pageshow", show);
    return { destroy: destroy, refresh: sync };
  }
  function createDisplay(options) {
    options = options || {}; var win = options.window || window, game = options.game, net = transport(win, game, options.getClient), now = options.now || Date.now;
    var code = "", connected = false, lastSeen = 0, currentVersion = -1, currentPhase = "", actions = [], pending = null, source = identity("screen_"), dead = false, notice = "", timer;
    function snapshot() { var online = connected && lastSeen > 0 && now() - lastSeen <= 7000; return { connected: connected, hostOnline: online, code: code, actions: online ? actions.slice() : [], pending: !!pending, message: notice || (!code ? "Connect a room to use the show controls." : !connected ? "Connecting show controls…" : online ? (actions.length ? "Run the show from this laptop." : "Players answer on their phones.") : "Keep the host's phone open to run the show."), revision: currentVersion }; }
    function notify() { if (!dead && options.onChange) { options.onChange(snapshot()); } }
    function query() { if (code && connected) { net.send({ t: "query", game: game, code: code }); } }
    function receive(message) {
      if (dead || !message || message.game !== game || message.code !== code) { return; }
      if (message.t === "state" && integer(message.version) && typeof message.phase === "string" && message.phase.length <= 100 && Array.isArray(message.actions)) {
        if (currentVersion >= 0 && message.version < currentVersion) { return; }
        currentVersion = message.version; currentPhase = message.phase; lastSeen = now(); notice = "";
        var map = ACTIONS[game]; actions = message.actions.filter(function (item) { return item && Object.prototype.hasOwnProperty.call(map, item.id); }).slice(0, 8).map(function (item) { return { id: item.id, label: map[item.id] }; }); notify();
      } else if (message.t === "ack" && pending && message.source === source && message.nonce === pending.nonce) { pending = null; notice = message.ok ? "" : String(message.reason || "Try the current control.").slice(0, 120); notify(); query(); }
    }
    function connect(next) {
      if (dead) { return; } next = validCode(next) ? next : ""; if (next === code) { return; }
      net.stop(); code = next; connected = false; lastSeen = 0; currentVersion = -1; currentPhase = ""; actions = []; pending = null; notice = ""; notify();
      if (code) { net.connect(code, receive, function (state) { if (dead) { return; } connected = state === "SUBSCRIBED"; if (!connected) { lastSeen = 0; } notify(); if (connected) { query(); } }); }
    }
    function act(action) {
      var state = snapshot(); if (dead || !state.hostOnline || pending || !actions.some(function (item) { return item.id === action; })) { return false; }
      pending = { nonce: identity("action_"), at: now() }; notice = "Starting…";
      net.send({ t: "act", game: game, code: code, action: action, source: source, nonce: pending.nonce, version: currentVersion, phase: currentPhase }); notify(); return true;
    }
    timer = win.setInterval(function () { if (dead) { return; } if (pending && now() - pending.at > 6000) { pending = null; notice = "No reply yet. Check the host's phone, then try again."; } notify(); query(); }, 3000);
    function destroy() { if (dead) { return; } dead = true; win.clearInterval(timer); net.destroy(); }
    return { connect: connect, act: act, destroy: destroy, state: snapshot };
  }
  function mount(win) {
    var doc = win.document, target = doc.getElementById("live-controls"); if (!target) { return null; }
    var params = new win.URLSearchParams(win.location.search), game = params.get("game"); if (!ACTIONS[game]) { return null; }
    var lastPaint = "";
    var display = createDisplay({ window: win, game: game, onChange: function (state) {
      var paint = JSON.stringify([state.message, state.pending, state.actions]); if (paint === lastPaint) { return; } lastPaint = paint;
      target.textContent = ""; target.setAttribute("aria-label", "Shared show controls");
      var note = doc.createElement("p"); note.className = "stage-controls-status"; note.setAttribute("role", "status"); note.textContent = state.message; target.appendChild(note);
      state.actions.forEach(function (action) { var button = doc.createElement("button"); button.type = "button"; button.className = "night-btn stage-control-button"; button.textContent = action.label; button.disabled = state.pending; button.onclick = function () { display.act(action.id); }; target.appendChild(button); });
    } });
    function room(event) { var detail = event.detail || {}; if (detail.game === game) { display.connect(detail.connected ? detail.code : ""); } }
    function action(event) { var detail = event.detail || {}; if (detail.game === game && detail.code === display.state().code) { display.act(detail.action); } }
    function hide() { display.connect(""); }
    win.addEventListener("dessie:stage-room", room); win.addEventListener("dessie:stage-action", action); win.addEventListener("pagehide", hide);
    return display;
  }
  return { attachHost: attachHost, createDisplay: createDisplay, mount: mount, publicActions: publicActions };
}));

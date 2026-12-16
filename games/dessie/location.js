(function () {
  "use strict";
  var params = new URLSearchParams(location.search), slug = params.get("game") || "thirty", game = window.DessieGames && DessieGames.get(slug);
  if (!game) { location.replace("./?mode=laptop"); return; }
  if (slug === "buzzer") { location.replace("../quizshow/laptop.html" + location.hash); return; }
  var frame = document.getElementById("game-display"), room = "", camera = null, client = null, ended = false, lastQR = "";
  var shell = document.getElementById("location-shell");
  var start = document.getElementById("start-location-camera"), input = document.getElementById("location-name"), message = document.getElementById("camera-message");
  document.title = game.name + " · Linked laptops"; document.getElementById("location-title").textContent = game.name;
  var initial = location.hash.slice(1).toUpperCase(), valid = /^[A-Z]{5}$/.test(initial);
  frame.src = "tv.html?game=" + slug + "&embed=1&location=1&v=laptop-show-1" + (valid ? "#" + initial : "");
  try { input.value = sessionStorage.getItem("dessie_location_name") || ""; } catch (e) {}
  function say(text, error) { message.textContent = text; message.setAttribute("data-error", String(!!error)); }
  function setRoom(code) {
    if (code !== room && camera) { camera.stop(); }
    room = code; start.disabled = !room;
    var roomPill = document.getElementById("location-room-pill"); if (roomPill) { roomPill.hidden = !room; roomPill.textContent = room; }
    if (room && room !== lastQR) {
      var phoneURL = window.DessieGames.phoneURL(slug, location.href, room), phoneLink = document.getElementById("location-player-link"), qr = document.getElementById("location-player-qr");
      if (phoneLink) { phoneLink.href = phoneURL; }
      if (qr) { qr.textContent = ""; if (window.QRCode) { try { new window.QRCode(qr, { text: phoneURL, width: 96, height: 96, colorDark: "#11182d", colorLight: "#ffffff", correctLevel: window.QRCode.CorrectLevel.M }); } catch (e) { qr.textContent = room; } } else { qr.textContent = room; } }
      lastQR = room;
    }
    document.body.setAttribute("data-location-connected", String(!!room));
    document.getElementById("location-share").hidden = !room;
    document.getElementById("location-status").textContent = room ? "Room " + room + " · Questions and scores here. Players answer on phones." : "Create a room on your phone, then type its code on the stage.";
    if (room) {
      var link = new URL(location.href); link.hash = room;
      document.getElementById("location-link").value = link.href; history.replaceState(null, "", "#" + room);
    } else { history.replaceState(null, "", location.pathname + location.search); }
  }
  window.addEventListener("message", function (event) {
    var data = event.data;
    if (ended || event.origin !== location.origin || event.source !== frame.contentWindow || !data || data.type !== "dessie:location-room" || data.game !== slug) { return; }
    if (data.connected === true && typeof data.code === "string" && /^[A-Z]{5}$/.test(data.code)) { setRoom(data.code); }
    else if (data.connected === false) { setRoom(""); }
  });
  function getCamera() {
    if (camera) { return camera; }
    if (!window.DessieCamera || !window.supabase) { throw new Error("Camera service hasn't loaded. Refresh and try again."); }
    var cfg = window.HB_ONLINE || {};
    if (!cfg.url || !cfg.key) { throw new Error("Camera service is unavailable."); }
    if (!client) { client = window.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } }); }
    var identity = "location_" + (window.crypto && crypto.randomUUID ? crypto.randomUUID() : Date.now().toString(36) + Math.random().toString(36).slice(2));
    camera = window.DessieCamera.create({ getClient: function () { return Promise.resolve(client); }, config: cfg, myId: identity, channelPrefix: "location_vid_" + slug + "_", remotePriority: true, layout: false, mount: document.getElementById("location-cameras"), toast: function (text) { say(text, true); } });
    camera.onChange(function () {
      start.textContent = camera.on ? "Leave cameras" : camera.pending ? "Cancel request" : "Join cameras";
      if (shell) {
        if (camera.on && shell.getAttribute("data-camera-on") !== "true") { shell.setAttribute("data-join-expanded", "false"); }
        shell.setAttribute("data-camera-on", String(camera.on));
      }
      if (camera.on) { say(camera.cam === false ? "Joined with microphone only." : camera.remoteCount ? camera.remoteCount + " other location" + (camera.remoteCount === 1 ? "" : "s") + " in the call." : "Joined. Waiting for the other laptops."); }
      var joinToggle = document.getElementById("toggle-location-join"); if (joinToggle) { joinToggle.hidden = !camera.on; }
    });
    return camera;
  }
  start.addEventListener("click", async function () {
    if (!room || ended) { return; }
    var name = input.value.trim();
    try {
      var call = getCamera();
      if (call.on || call.pending) { call.stop(); say("Camera call left. The shared game is still connected."); return; }
      if (!name) { say("Enter your location's name first.", true); input.focus(); return; }
      try { sessionStorage.setItem("dessie_location_name", name); } catch (e) {}
      say("Waiting for camera and microphone permission…");
      var code = room, result = await call.start(code, name);
      if (ended || code !== room) { call.stop(); return; }
      if (result !== false && call.on) { say(call.remoteCount ? call.remoteCount + " other location" + (call.remoteCount === 1 ? "" : "s") + " in the call." : "Joined. Waiting for the other laptops."); }
    } catch (error) { say(error.message || "Couldn't join the camera call. You can keep playing.", true); }
  });
  document.getElementById("enable-location-voice").addEventListener("click", function () {
    try {
      var button = frame.contentDocument.querySelector(".dh-voice");
      if (button && button.getAttribute("aria-pressed") !== "true") { button.click(); }
      if (button) { say("Seanie's voice is enabled on this laptop."); }
    } catch (e) { say("Use Enable voice inside the game display."); }
  });
  document.getElementById("copy-location").addEventListener("click", async function () {
    var field = document.getElementById("location-link");
    try { await navigator.clipboard.writeText(field.value); say("Laptop invitation copied. Send it to the other locations."); }
    catch (e) { field.focus(); field.select(); say("Select and copy the laptop invitation link."); }
  });
  input.addEventListener("change", function () { if (camera && camera.on && camera.setName) { camera.setName(input.value.trim() || "Location"); } });
  var joinToggle = document.getElementById("toggle-location-join");
  if (joinToggle && shell) { joinToggle.addEventListener("click", function () { var expanded = shell.getAttribute("data-join-expanded") !== "true"; shell.setAttribute("data-join-expanded", String(expanded)); joinToggle.setAttribute("aria-expanded", String(expanded)); joinToggle.textContent = expanded ? "Hide join code" : "Show join code"; }); }
  var fullscreen = document.getElementById("location-fullscreen"), collapse = document.getElementById("toggle-location-cameras");
  if (fullscreen) { fullscreen.addEventListener("click", async function () {
    try { if (document.fullscreenElement && document.exitFullscreen) { await document.exitFullscreen(); } else if (document.documentElement && document.documentElement.requestFullscreen) { await document.documentElement.requestFullscreen(); } else { say("Use your browser's full-screen control to fill this display."); } }
    catch (e) { say("Use your browser's full-screen control to fill this display."); }
  }); }
  if (collapse && shell) { collapse.addEventListener("click", function () { var hidden = shell.getAttribute("data-cameras-collapsed") !== "true"; shell.setAttribute("data-cameras-collapsed", String(hidden)); collapse.setAttribute("aria-pressed", String(hidden)); collapse.textContent = hidden ? "Show cameras" : "Hide cameras"; }); }
  window.addEventListener("pagehide", function () { ended = true; if (camera) { camera.destroy(); camera = null; } if (client && client.realtime) { try { client.realtime.disconnect(); } catch (e) {} } });
  window.addEventListener("pageshow", function (event) { if (event.persisted) { ended = false; frame.src = frame.src; setRoom(""); } });
}());

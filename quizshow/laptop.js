/* Location screens share one authoritative quiz. Phones remain the only player controllers. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.BuzzerLaptop = api; api.mount(root); }
}(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  function code(value) { return String(value || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 4); }
  function bridge(event, frame, origin, type) {
    return !!(event && event.origin === origin && frame && event.source === frame.contentWindow && event.data && event.data.type === (type || "dessie:buzzer:studio") && /^[A-Z]{4}$/.test(event.data.code || ""));
  }
  function mount(win) {
    var doc = win.document, $ = function (id) { return doc.getElementById(id); }, params = new win.URLSearchParams(win.location.search);
    var local = params.get("local") === "1", suffix = local ? "&local=1" : "", role = "", activeCode = "", confirmed = false, camera = null, client = null, pendingClient = null, leaving = false, callActive = false;
    function status(text) { $("camera-status").textContent = text; }
    function joinDisclosure() { $("join-details-toggle").textContent = $("join-details").open ? "Hide join code" : "Show join code"; }
    function cameraLayout(on) {
      if (on !== callActive) { $("join-details").open = !on; }
      callActive = on; $("camera-rail").classList.toggle("call-active", on); joinDisclosure();
    }
    $("join-details").addEventListener("toggle", joinDisclosure);
    function cameraCleanup() { if (camera) { camera.destroy(); camera = null; } $("camera-button").disabled = true; $("camera-panel").classList.remove("camera-active"); $("cameras-toggle").classList.remove("call-on"); cameraLayout(false); }
    function clientForCamera() {
      if (client) { return Promise.resolve(client); }
      if (pendingClient) { return pendingClient; }
      pendingClient = new Promise(function (resolve, reject) {
        var cfg = win.HB_ONLINE || {};
        if (!cfg.url || !cfg.key) { reject(new Error("The camera connection is not configured.")); return; }
        function ready() { if (!win.supabase) { reject(new Error("Couldn't load the camera service. Refresh and try again.")); return; } client = win.supabase.createClient(cfg.url, cfg.key, { auth: { persistSession: false, autoRefreshToken: false } }); resolve(client); }
        if (win.supabase) { ready(); return; }
        var script = doc.createElement("script"), timeout = win.setTimeout(function () { reject(new Error("The camera service timed out. Try again.")); }, 12000);
        script.src = "../games/dessie/vendor/supabase-2.45.4.min.js";
        script.onload = function () { win.clearTimeout(timeout); ready(); }; script.onerror = function () { win.clearTimeout(timeout); reject(new Error("Couldn't load the camera service. You can keep playing without cameras.")); }; doc.head.appendChild(script);
      }).catch(function (error) { pendingClient = null; throw error; }); return pendingClient;
    }
    function links() {
      var invite = new win.URL("laptop.html", win.location.href), phone = new win.URL("play.html", win.location.href);
      invite.search = "?v=laptop-show-1" + (local ? "&local=1" : ""); phone.search = invite.search + "&screen=laptop";
      invite.hash = activeCode; phone.hash = activeCode;
      $("invite-link").href = invite.href; $("invite-link").textContent = invite.href;
      $("phone-link").href = phone.href; $("phone-link").textContent = "Open phone buzzer ↗"; $("phone-link").title = phone.href;
      var qr = $("phone-qr"); qr.textContent = "";
      if (win.QRCode) { try { new win.QRCode(qr, { text: phone.href, width: 86, height: 86, colorDark: "#171033", colorLight: "#ffffff", correctLevel: win.QRCode.CorrectLevel.M }); } catch (e) { qr.textContent = activeCode; } } else { qr.textContent = activeCode; }
      $("share-row").hidden = false;
    }
    function setRoom(next, verified) {
      if (!/^[A-Z]{4}$/.test(next)) { return; }
      if (activeCode === next && confirmed === (verified === true)) { return; }
      if (activeCode !== next) { cameraCleanup(); activeCode = next; confirmed = false; $("room-code").textContent = activeCode; links(); }
      confirmed = verified === true; $("share-row").hidden = !confirmed;
      $("camera-button").disabled = !confirmed && !(camera && (camera.on || camera.pending)); status(confirmed ? "Cameras are optional. Choose Join cameras when your location is ready." : "Waiting for the first studio to confirm this show code.");
      win.history.replaceState(null, "", win.location.pathname + win.location.search + "#" + activeCode);
    }
    function enter(nextRole, nextCode) {
      cameraCleanup(); role = nextRole; activeCode = ""; confirmed = false; doc.body.setAttribute("data-role", role);
      $("welcome").hidden = true; $("room").hidden = false; $("share-row").hidden = true;
      $("role-label").textContent = role === "host" ? "FIRST LOCATION · STUDIO" : "JOINED LOCATION · LIVE";
      $("room-hint").textContent = role === "host" ? "Click Open the studio below, then invite the other laptop locations and phone players." : "This screen follows the first studio. Players answer on their phones.";
      $("host-note").hidden = role !== "host"; $("connection-retry").hidden = true;
      $("voice-button").hidden = role === "host";
      $("show-frame").src = role === "host" ? "index.html?laptop=1&embed=1&v=laptop-show-1" + suffix : "watch.html?laptop=1&embed=1&v=laptop-show-1" + suffix + "#" + nextCode;
      if (role === "guest") { setRoom(nextCode, false); }
    }
    $("host-button").onclick = function () { enter("host", ""); };
    $("join-code").oninput = function () { this.value = code(this.value); };
    $("join-form").onsubmit = function (event) { event.preventDefault(); var next = code($("join-code").value); if (next.length !== 4) { $("entry-status").textContent = "Enter the four-letter code from the first studio."; return; } enter("guest", next); };
    win.addEventListener("message", function (event) {
      var type = role === "host" ? "dessie:buzzer:studio" : "dessie:buzzer:watch";
      if (!role || !bridge(event, $("show-frame"), win.location.origin, type) || role === "guest" && event.data.code !== activeCode) { return; }
      setRoom(event.data.code, event.data.connected !== false);
      $("connection-retry").hidden = event.data.connection !== "error" && event.data.connection !== "waiting";
      doc.body.setAttribute("data-phase", event.data.phase || "lobby");
      $("room-hint").textContent = event.data.connected === false ? event.data.connection === "error" ? "Connection interrupted. Choose Retry connection." : event.data.connection === "waiting" ? "Waiting for the first studio. Check its current show code." : "Connecting to the show…" : "Questions here. Answers on phones. Share this code with every location.";
    });
    $("connection-retry").onclick = function () {
      $("connection-retry").hidden = true; $("room-hint").textContent = "Reconnecting this studio to the phone buzzers…";
      $("show-frame").contentWindow.postMessage({ type: "dessie:buzzer:retry" }, win.location.origin);
    };
    $("fullscreen-button").onclick = async function () {
      try {
        if (doc.fullscreenElement && doc.exitFullscreen) { await doc.exitFullscreen(); }
        else if (doc.documentElement.requestFullscreen) { await doc.documentElement.requestFullscreen(); }
        else { status("Use your browser's full-screen control to enlarge the show."); }
      } catch (e) { status("Full screen wasn't available. The show is still running."); }
    };
    doc.addEventListener("fullscreenchange", function () { $("fullscreen-button").textContent = doc.fullscreenElement ? "Exit full screen" : "Full screen"; });
    $("cameras-toggle").onclick = function () {
      var hidden = $("room-grid").classList.toggle("cameras-collapsed");
      this.textContent = hidden ? "Show cameras" : "Hide cameras"; this.setAttribute("aria-expanded", String(!hidden));
    };
    $("camera-button").onclick = async function () {
      var button = this, name = $("location-name").value.trim();
      if (camera && (camera.on || camera.pending)) { camera.stop(); return; }
      if (!activeCode || !confirmed || leaving) { return; }
      if (!name) { status("Give your location a name first."); $("location-name").focus(); return; }
      if (!win.DessieCamera) { status("The camera controls haven't loaded. Refresh this page and try again."); return; }
      if (!camera) {
        camera = win.DessieCamera.create({ getClient: clientForCamera, config: win.HB_ONLINE || {}, myId: "location_" + Math.random().toString(36).slice(2) + Date.now().toString(36), channelPrefix: "qs_vid_", remotePriority: true, layout: false, mount: $("camera-mount"), toast: status });
        camera.onChange(function (on, state) { button.disabled = leaving || (!confirmed && !on && !state.pending); $("camera-panel").classList.toggle("camera-active", on); cameraLayout(on); $("camera-panel").querySelector("h2").textContent = on ? state.remoteCount ? "Other locations" : "Waiting for your friends" : "Your camera call"; $("cameras-toggle").classList.toggle("call-on", on); button.textContent = state.pending ? "Cancel camera request" : on ? "Leave cameras" : "Join cameras"; status(state.pending ? "Allow the camera and microphone in your browser, or cancel this request." : on ? "Camera call joined. Mute or turn off your camera below." : "Camera call left. The show is still running."); });
      }
      var requestedCamera = camera;
      try { await requestedCamera.start(activeCode, name); }
      catch (error) { status(error.message || "Couldn't join the camera call. You can keep watching the show."); }
      finally { if (!leaving && camera === requestedCamera) { button.disabled = !confirmed && !(camera && (camera.on || camera.pending)); } }
    };
    $("voice-button").onclick = function () {
      try { var voice = $("show-frame").contentDocument.querySelector(".dh-voice"); if (voice && voice.getAttribute("aria-pressed") !== "true") { voice.click(); } status(voice ? "Seanie's voice is enabled on this laptop." : "Use Enable voice inside the show display."); }
      catch (e) { status("Use Enable voice inside the show display."); }
    };
    $("location-name").addEventListener("input", function () { if (camera && camera.on && camera.setName) { camera.setName(this.value.trim() || "Our location"); } });
    $("copy-button").onclick = async function () { try { await win.navigator.clipboard.writeText($("invite-link").href); this.textContent = "Link copied"; } catch (e) { this.textContent = "Select and copy the location link"; } };
    $("leave-button").onclick = function () { cameraCleanup(); $("show-frame").removeAttribute("src"); role = ""; activeCode = ""; $("room").hidden = true; $("welcome").hidden = false; win.history.replaceState(null, "", win.location.pathname + win.location.search); };
    win.addEventListener("pagehide", function () { leaving = true; cameraCleanup(); });
    win.addEventListener("pageshow", function (event) { if (event.persisted) { leaving = false; cameraCleanup(); $("camera-button").disabled = !confirmed && !(camera && (camera.on || camera.pending)); status("Cameras are off after returning to this screen. Choose Join cameras to reconnect."); } });
    var initial = code(win.location.hash.slice(1)); if (initial.length === 4) { $("join-code").value = initial; enter("guest", initial); }
  }
  return { code: code, bridge: bridge, mount: mount };
}));

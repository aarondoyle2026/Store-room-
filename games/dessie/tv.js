/* Read-only TV companion. Only each game's public projector reaches the DOM or host. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.DessieTV = api; api.mount(root); }
}(typeof window !== "undefined" ? window : this, function () {
  "use strict";
  function cleanCode(value) { return String(value || "").toUpperCase().replace(/[^A-Z]/g, "").slice(0, 5); }
  function stateMatches(state, slug) {
    if (!state || typeof state !== "object" || Array.isArray(state)) { return false; }
    if (state.game) { return state.game === slug; }
    // Harbour's original room format predates the shared game tag.
    return slug === "harbour" && state.online === true && Array.isArray(state.players) && typeof state.phase === "string";
  }
  function readRoom(client, code) { return client.from("hb_rooms").select("state,ver").eq("code", code).maybeSingle(); }
  function createViewer(client, options) {
    var code = "", version = -1, epoch = 0, channel = null, timer = null, stopped = true;
    var setEvery = options.setInterval || setInterval, clearEvery = options.clearInterval || clearInterval;
    function connection(ok, message) { if (options.onConnection) { options.onConnection(ok, message); } }
    function accept(row, stamp) {
      if (stamp !== epoch || stopped) { return false; }
      if (!row || !stateMatches(row.state, options.game)) { return false; }
      var next = Number(row.ver);
      if (!isFinite(next) || next < 0 || next <= version) { return true; }
      var view = options.project(row.state); version = next;
      options.onView(view, code); return true;
    }
    function stop() {
      stopped = true; epoch++; version = -1; code = "";
      if (timer !== null) { clearEvery(timer); timer = null; }
      if (channel) { try { client.removeChannel(channel); } catch (e) {} channel = null; }
    }
    async function poll(stamp) {
      try {
        var result = await readRoom(client, code);
        if (stamp !== epoch || stopped) { return; }
        if (result.error) { throw result.error; }
        if (!result.data) { connection(false, "Room unavailable. Check the host's phone."); return; }
        if (!accept(result.data, stamp)) { connection(false, "This room no longer matches the selected game."); return; }
        connection(true, "Connected");
      } catch (e) { if (stamp === epoch && !stopped) { connection(false, "Reconnecting — check the internet connection."); } }
    }
    async function connect(value) {
      var requested = cleanCode(value); if (!/^[A-Z]{5}$/.test(requested)) { throw new Error("Enter the five-letter code from the host's phone."); }
      stop(); stopped = false; code = requested; var stamp = epoch;
      var result;
      try { result = await readRoom(client, requested); } catch (e) { if (stamp === epoch) { stop(); } throw new Error("Couldn't connect. Check the internet and try again."); }
      if (stamp !== epoch || stopped) { return false; }
      if (result.error) { stop(); throw new Error("Couldn't connect. Check the internet and try again."); }
      if (!result.data) { stop(); throw new Error("Room not found. Create it on a phone first, then check the code."); }
      if (!stateMatches(result.data.state, options.game)) { stop(); throw new Error("That code belongs to a different game. Check the game and room code."); }
      accept(result.data, stamp); connection(true, "Connected");
      try {
        channel = client.channel("dessie_tv_" + requested + "_" + stamp).on("postgres_changes", { event: "UPDATE", schema: "public", table: "hb_rooms", filter: "code=eq." + requested }, function (event) {
          if (stamp !== epoch || stopped) { return; }
          if (accept(event.new, stamp)) { connection(true, "Connected"); }
        }).subscribe(function (status) {
          if (stamp !== epoch || stopped) { return; }
          if (status === "SUBSCRIBED") { connection(true, "Connected"); }
          else if (status === "CHANNEL_ERROR" || status === "TIMED_OUT" || status === "CLOSED") { connection(false, "Checking for updates every five seconds…"); }
        });
      } catch (e) { connection(false, "Checking for updates every five seconds…"); }
      timer = setEvery(function () { poll(stamp); }, 5000); return true;
    }
    return { connect: connect, stop: stop };
  }
  function mount(win) {
    var doc = win.document, params = new win.URLSearchParams(win.location.search), slug = params.get("game") || "thirty", app = params.get("app") === "1";
    var game = win.DessieGames.get(slug), host = win.DessieHost;
    var embedded = params.get("embed") === "1" && params.get("location") === "1";
    if (embedded) { doc.body.setAttribute("data-location-embedded", "true"); }
    function notifyStage(connected, code) {
      if (win.CustomEvent && win.dispatchEvent) { win.dispatchEvent(new win.CustomEvent("dessie:stage-room", { detail: { game: slug, code: code || "", connected: !!connected } })); }
    }
    function notifyRoom(connected, code) {
      notifyStage(connected, code);
      if (embedded && win.parent !== win) { win.parent.postMessage({ type: "dessie:location-room", game: slug, connected: !!connected, code: connected ? code : "" }, win.location.origin); }
    }
    if (!game) { win.location.replace("./" + (app ? "?app=1" : "")); return; }
    if (slug === "buzzer") { win.location.replace(win.DessieGames.route(slug, "tv", app)); return; }
    var input = doc.getElementById("room-code"), button = doc.getElementById("connect-button"), status = doc.getElementById("connect-status"), setup = doc.getElementById("tv-setup"), live = doc.getElementById("tv-live");
    var viewer = null, connecting = false, connectEpoch = 0, tick = null, end = 0, duration = 0, currentRoom = "";
    doc.title = game.name + " · Seanie on TV";
    doc.getElementById("game-title").textContent = game.name;
    doc.getElementById("game-description").textContent = game.short + " Seanie and the scores here; game controls on your phones.";
    doc.getElementById("back-menu").href = "./" + (app ? "?app=1" : "");
    doc.querySelector(".night-brand").href = "./" + (app ? "?app=1" : "");
    doc.documentElement.style.setProperty("--yellow", game.color);
    if (host) { host.setGame(slug); host.event({ game: slug, type: "intro", key: "tv:" + slug + ":intro" }); }
    function qr(id, linkId, code) {
      var url = win.DessieGames.phoneURL(slug, win.location.href, code), box = doc.getElementById(id), link = doc.getElementById(linkId);
      link.href = url; link.textContent = url.replace(/^https?:\/\//, ""); box.textContent = "";
      if (win.QRCode) { try { new win.QRCode(box, { text: url, width: 176, height: 176, colorDark: "#171033", colorLight: "#ffffff", correctLevel: win.QRCode.CorrectLevel.M }); } catch (e) { box.textContent = "Open the link below"; } }
      else { box.textContent = "Open the link below"; }
    }
    qr("setup-qr", "setup-phone-link", "");
    if (app) { doc.getElementById("setup-phone-link").tabIndex = -1; doc.getElementById("live-phone-link").tabIndex = -1; }
    function message(text, error) { status.textContent = text; status.setAttribute("data-error", String(!!error)); }
    function connection(ok, text) {
      var badge = doc.getElementById("live-connection"); badge.textContent = text; badge.setAttribute("data-offline", String(!ok));
      if (currentRoom) { notifyStage(ok, currentRoom); }
    }
    function timer() {
      var el = doc.getElementById("live-timer");
      if (!end) { el.hidden = true; return; }
      var seconds = Math.max(0, Math.ceil((end - Date.now()) / 1000));
      // The room's timer governs the game; this is only a public display.
      el.hidden = false; el.setAttribute("data-expired", String(seconds <= 0)); el.textContent = seconds > 0 ? Math.min(seconds, duration || seconds) + "s" : "Time’s up";
    }
    function setText(id, value) { var el = doc.getElementById(id); if (el) { el.textContent = value == null ? "" : String(value); } return el; }
    function publicContent(view) {
      var area = doc.getElementById("live-public"); if (!area) { return; }
      area.textContent = ""; area.hidden = true;
      if (view.board && (win.DessieBoards && win.DessieBoards.render || view.board.kind === "harbour" && win.DessieHarbourBoard)) {
        var board = view.board.kind === "harbour" && win.DessieHarbourBoard ? win.DessieHarbourBoard.render(view, doc) : win.DessieBoards.render(view, doc); if (board) { area.appendChild(board); area.hidden = false; return; }
      }
      if (Array.isArray(view.cards) && view.cards.length) {
        var cards = doc.createElement("div"); cards.className = "public-cards";
        view.cards.slice(0, 10).forEach(function (item) { var card = doc.createElement("div"); card.className = "public-card"; card.textContent = typeof item === "string" ? item : item.text || ""; if (item.label) { var label = doc.createElement("small"); label.textContent = item.label; card.prepend(label); } cards.appendChild(card); });
        area.appendChild(cards); area.hidden = false;
      }
      if (Array.isArray(view.review) && view.review.length) {
        var review = doc.createElement("div"); review.className = "stage-review";
        view.review.slice(0, 10).forEach(function (item) { var row = doc.createElement("p"), answer = doc.createElement("strong"); row.textContent = (item.number ? item.number + ". " : "") + String(item.question || "") + " · "; answer.textContent = item.answer || ""; row.appendChild(answer); review.appendChild(row); }); area.appendChild(review); area.hidden = false;
      }
    }
    function render(view, code) {
      setup.hidden = true; live.hidden = false; currentRoom = code;
      notifyRoom(true, code);
      doc.body.setAttribute("data-stage-game", slug); doc.body.setAttribute("data-stage-phase", view.phase || "lobby");
      doc.body.setAttribute("data-stage-question", String(!!(view.question && view.question.text)));
      doc.body.setAttribute("data-stage-board", String(!!view.board));
      setText("stage-game-name", game.name); setText("live-code", code);
      setText("live-title", view.question && view.question.text ? view.question.text : view.prompt || view.headline || (view.progress && view.progress.team && (view.phase === "turn" || view.phase === "ready") ? view.progress.team + (view.phase === "turn" ? " is up!" : " is next") : view.title || game.name));
      var phaseNames = { lobby: "Getting everyone in", spin: "Choose your category", question: "Question", pubq: "Question", result: "The result", roundEnd: "Round complete", pubBreak: "Round complete", mark: "Answer time", over: "The final scores", winner: "We have a winner", ready: "Up next", turn: "On the clock", play: "On the clock", roll: "Your move", buy: "Decision time", debt: "A little business", end: "Move complete", intro: "A new round", choose: "Make your choice", judge: "The reader decides", vote: "Cast your vote", verdict: "The verdict", talk: "Talk it out", peek: "Check your card", pass: "Players, get ready", hand: "Make your choice", toczar: "The reader decides" };
      setText("live-phase", phaseNames[view.phase] || "Game in progress");
      var progress = view.progress || {}, question = view.question || {};
      var progressText = progress.label || (question.number ? "Question " + question.number + (question.total ? " of " + question.total : "") : "");
      if (question.category) { progressText = question.category + (progressText ? " · " + progressText : ""); }
      setText("live-progress", progressText);
      setText("live-summary", view.summary || "Watch the game here. Make your choices on your phone.");
      var options = doc.getElementById("live-options"), answer = view.answer || null;
      if (options) {
        options.textContent = ""; options.hidden = !Array.isArray(question.options) || !question.options.length;
        (Array.isArray(question.options) ? question.options : []).slice(0, 4).forEach(function (value, index) {
          var box = doc.createElement("div"), letter = doc.createElement("small"), label = doc.createElement("span"); box.className = "stage-option";
          if (answer && typeof answer.index === "number") { box.className += index === answer.index ? " right" : " wrong"; }
          if (answer && answer.chosenIndex === index) { box.className += " chosen"; }
          letter.textContent = "ABCD"[index]; label.textContent = value; box.appendChild(letter); box.appendChild(label); options.appendChild(box);
        });
      }
      var resultText = answer && answer.text ? "Answer · " + answer.text : view.result ? [view.result.title, view.result.text].filter(Boolean).join(" · ") : "";
      var answerBox = setText("live-answer", resultText); if (answerBox) { answerBox.hidden = !resultText; }
      publicContent(view);
      var scores = doc.getElementById("live-scores"); scores.textContent = "";
      (view.players || []).slice(0, 40).forEach(function (player, index) {
        var box = doc.createElement("div"), name = doc.createElement("strong"), score = doc.createElement("span"); box.className = "score-card";
        name.textContent = player.name; score.textContent = typeof player.score === "number" && isFinite(player.score) ? String(player.score) : "—";
        if (typeof progress.team === "string" && player.name === progress.team) { box.className += " current"; }
        box.appendChild(name); box.appendChild(score); scores.appendChild(box);
      });
      if (!scores.children.length) { var empty = doc.createElement("p"); empty.className = "empty-score"; empty.textContent = "Your players and teams will appear here."; scores.appendChild(empty); }
      end = view.timed && typeof view.endsAt === "number" ? view.endsAt : 0; duration = Number(view.durationSeconds) || 0; timer();
      if (!tick) { tick = win.setInterval(timer, 250); }
      if (host) { host.event({ game: slug, type: view.cue || "ready", key: "tv:" + code + ":" + view.key, timed: !!view.timed, speaker: true }); }
    }
    function getViewer() {
      if (viewer) { return viewer; }
      var config = win.HB_ONLINE || {};
      if (!win.supabase || !config.url || !config.key) { throw new Error("The connection service hasn't loaded. Refresh this page and try again."); }
      var client = win.supabase.createClient(config.url, config.key, { auth: { persistSession: false, autoRefreshToken: false } });
      viewer = createViewer(client, { game: slug, project: win.DessieAdapters[slug], onView: render, onConnection: connection }); return viewer;
    }
    async function connect(event) {
      if (event) { event.preventDefault(); }
      if (connecting) { return; }
      if (!/^[A-Z]{5}$/.test(input.value)) { message("Enter the five-letter code from the host's phone.", true); return; }
      connecting = true; button.disabled = true; message("Connecting…", false); var stamp = ++connectEpoch;
      var timeout = win.setTimeout(function () { if (stamp === connectEpoch && connecting) { if (viewer) { viewer.stop(); } connecting = false; button.disabled = false; connectEpoch++; message("Connection timed out. Check the internet and try again.", true); } }, 12000);
      try {
        var connected = await getViewer().connect(input.value);
        if (stamp !== connectEpoch || !connected) { return; }
        qr("live-qr", "live-phone-link", input.value);
        win.history.replaceState(null, "", "#" + input.value); message("Connected.", false);
        var control = doc.getElementById("disconnect-button"); control.focus(); if (win.DessieRemote && app) { win.DessieRemote.focus(control); }
      } catch (e) { if (stamp === connectEpoch) { message(e.message || "Couldn't connect. Try again.", true); setup.hidden = false; live.hidden = true; } }
      finally { win.clearTimeout(timeout); if (stamp === connectEpoch) { connecting = false; button.disabled = false; } }
    }
    doc.getElementById("code-form").addEventListener("submit", connect);
    input.addEventListener("input", function () { input.value = cleanCode(input.value); });
    if (app) { input.readOnly = true; input.tabIndex = -1; input.placeholder = "— — — — —"; }
    var keypad = doc.getElementById("code-keypad"); keypad.hidden = !app;
    "ABCDEFGHJKLMNPQRSTUVWXYZ".split("").forEach(function (letter, index) {
      var key = doc.createElement("button"); key.type = "button"; key.textContent = letter; key.setAttribute("aria-label", "Add " + letter);
      if (index === 0) { key.setAttribute("data-remote-default", ""); }
      key.onclick = function () { input.value = cleanCode(input.value + letter); }; keypad.appendChild(key);
    });
    [["Delete", function () { input.value = input.value.slice(0, -1); }], ["Clear", function () { input.value = ""; }]].forEach(function (item) { var key = doc.createElement("button"); key.type = "button"; key.textContent = item[0]; key.className = "key-wide"; key.onclick = item[1]; keypad.appendChild(key); });
    doc.getElementById("disconnect-button").onclick = function () {
      notifyRoom(false, ""); currentRoom = "";
      connectEpoch++; connecting = false; button.disabled = false; if (viewer) { viewer.stop(); }
      if (host && host.stop) { host.stop(); } if (tick) { win.clearInterval(tick); tick = null; } end = 0;
      if (host) { host.event({ game: slug, type: "lobby", key: "tv:reset:" + connectEpoch, timed: false, speaker: true }); }
      live.hidden = true; setup.hidden = false; input.value = ""; win.history.replaceState(null, "", win.location.pathname + win.location.search);
      qr("setup-qr", "setup-phone-link", ""); message("Create or join another room on your phone, then enter its code.", false);
      if (win.DessieRemote && app) { win.DessieRemote.focus(keypad.querySelector("button")); } else { input.focus(); }
    };
    win.addEventListener("pagehide", function () { notifyRoom(false, ""); connectEpoch++; if (viewer) { viewer.stop(); } if (tick) { win.clearInterval(tick); } if (host && host.stop) { host.stop(); } });
    var initial = cleanCode(win.location.hash.slice(1)); if (initial.length === 5) { input.value = initial; connect(); }
  }
  return { cleanCode: cleanCode, stateMatches: stateMatches, readRoom: readRoom, createViewer: createViewer, mount: mount };
}));

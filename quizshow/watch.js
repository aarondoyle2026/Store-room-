/* Public display only: observe the studio state and request it with hi; never join or answer. */
(function (root, factory) {
  var api = factory();
  if (typeof module === "object" && module.exports) { module.exports = api; }
  else { root.BuzzerWatch = api; api.mount(root); }
}(typeof window !== "undefined" ? window : null, function () {
  "use strict";
  function text(value, limit) { return typeof value === "string" ? value.replace(/[\u0000-\u001f\u007f]/g, "").slice(0, limit || 100) : ""; }
  function number(value, fallback) { return typeof value === "number" && isFinite(value) ? value : fallback; }
  function project(raw) {
    raw = raw && typeof raw === "object" ? raw : {};
    var allowed = ["lobby", "intro", "title", "pick", "q", "rev", "steal", "board", "over"], phase = allowed.indexOf(raw.ph) >= 0 ? raw.ph : "lobby", q = phase === "q" || phase === "rev" ? raw.q || {} : {}, speech = raw.speech || {};
    var players = (Array.isArray(raw.players) ? raw.players : []).slice(0, 8).map(function (p) { p = p && typeof p === "object" ? p : {}; return { id: text(p.id, 80), name: text(p.name, 40), score: number(p.score, 0), out: p.out === true, clock: number(p.clock, null) }; });
    var view = { code: text(raw.code, 4), phase: phase, round: text(raw.rname, 80), rt: text(raw.rt, 20), msg: text(raw.msg, 2000), players: players, picked: text(raw.picked, 40), picker: text(raw.picker, 80), thief: text(raw.thief, 80),
      categories: (Array.isArray(raw.pickOpts) ? raw.pickOpts : []).slice(0, 3).map(function (x) { x = x && typeof x === "object" ? x : {}; return { id: text(x.id, 80), name: text(x.name, 80) }; }),
      speech: { key: text(speech.key, 160), at: number(speech.at, 0), text: text(speech.text, 2000), mood: text(speech.mood, 20) }, sentAt: number(raw.sentAt, 0), question: null, right: null };
    if ((phase === "q" || phase === "rev") && typeof q.text === "string") {
      view.question = { text: text(q.text, 1000), options: (Array.isArray(q.opts) ? q.opts : []).slice(0, 4).map(function (x) { return text(x, 500); }), category: text(q.cat, 100), duration: Math.max(0, number(q.dur, 0)), startedAt: Math.max(0, number(q.startedAt, 0)), seq: number(q.seq, 0) };
    }
    if (phase === "rev" && Number.isInteger(raw.right) && raw.right >= 0 && raw.right <= 3) { view.right = raw.right; }
    return view;
  }
  function mount(win) {
    var doc = win.document, $ = function (id) { return doc.getElementById(id); }, code = win.location.hash.slice(1).toUpperCase(), host = win.DessieHost, net = null, dead = false, interval = null, timer = null, lastView = null, lastSpeech = "", lastSeen = 0, received = false;
    if (!/^[A-Z]{4}$/.test(code)) { $("watch-status").textContent = "Enter a valid four-letter show code on the laptop page."; return; }
    $("watch-code").textContent = code;
    if (host) { host.setGame("buzzer"); host.setSpeaker(true); }
    function currentName(id, players) { for (var i = 0; i < players.length; i++) { if (players[i].id === id) { return players[i].name; } } return "A player"; }
    function tick() {
      var el = $("watch-timer"), q = lastView && lastView.question;
      if (!q || lastView.phase !== "q" || !q.startedAt || !q.duration) { el.hidden = true; return; }
      el.hidden = false; el.textContent = Math.max(0, Math.ceil((q.startedAt + q.duration - Date.now()) / 1000)) + "s";
    }
    function render(view) {
      lastView = view; $("watch-round").textContent = view.round || "THE SHOW IS LIVE";
      if (doc.body && doc.body.setAttribute) { doc.body.setAttribute("data-phase", view.phase); doc.body.setAttribute("data-question-size", view.question && view.question.text.length > 200 ? "very-long" : view.question && view.question.text.length > 120 ? "long" : "normal"); }
      var title = "Welcome to the show", summary = "Players join on their phones. The captain starts the game.", options = $("watch-options"); options.textContent = ""; options.hidden = true;
      if (view.question) {
        title = view.question.text; summary = view.question.category + (view.phase === "q" ? " · Answer on your phone." : " · The answer is revealed.");
        var colors = ["#307baa", "#b14365", "#987326", "#3a8b73"];
        view.question.options.forEach(function (answer, index) { var box = doc.createElement("div"), letter = doc.createElement("small"), label = doc.createElement("span"); box.className = "watch-option" + (view.phase === "rev" && view.right !== null ? index === view.right ? " right" : " wrong" : ""); box.style.background = colors[index]; letter.textContent = "ABCD"[index]; label.textContent = answer; box.appendChild(letter); box.appendChild(label); options.appendChild(box); }); options.hidden = false;
      } else if (view.phase === "intro") { title = "Here we go!"; summary = "Seanie is opening the show. Phones at the ready."; }
      else if (view.phase === "title") { title = view.round || "Next round"; summary = "Listen to Seanie, then answer on your phones."; }
      else if (view.phase === "pick") { title = currentName(view.picker, view.players) + " is choosing"; summary = view.categories.map(function (x) { return x.name; }).join(" · "); }
      else if (view.phase === "steal") { title = currentName(view.thief, view.players) + " is choosing who to rob"; summary = "The choice is made on their phone."; }
      else if (view.phase === "board") { title = "The scores are in"; summary = "The captain can start the next round from their phone."; }
      else if (view.phase === "over") { title = "We have a winner!"; summary = "Final scores are below. The captain can choose Play again."; }
      else if (view.phase === "rev") { title = "Get ready…"; summary = "The first studio is preparing the next question."; }
      $("watch-title").textContent = title; $("watch-summary").textContent = summary;
      var scores = $("watch-scores"); scores.textContent = "";
      view.players.forEach(function (player) { var box = doc.createElement("div"), name = doc.createElement("strong"), score = doc.createElement("span"), detail = doc.createElement("small"); box.className = "watch-score"; name.textContent = player.name; score.textContent = String(player.score); detail.textContent = player.out ? "Out of time" : player.clock !== null ? player.clock + " seconds" : "points"; box.appendChild(name); box.appendChild(score); box.appendChild(detail); scores.appendChild(box); });
      tick();
      if (host) {
        var key = view.speech.key || view.msg, spoken = view.speech.text || view.msg;
        if (key && key !== lastSpeech && spoken) {
          var at = view.speech.at, clock = view.sentAt || Date.now(), age = at ? Math.max(0, clock - at) : received ? 0 : 10001;
          var cue = view.phase === "over" ? "winner" : view.phase === "intro" || view.phase === "lobby" ? "intro" : view.phase === "title" ? "rules" : view.speech.mood === "laugh" ? "result" : "turn";
          lastSpeech = key; host.stop(); host.setSpeaker(true); host.say(spoken, { key: "buzzer:" + code + ":" + key, type: cue, silent: age > 10000, expiresAt: Date.now() + Math.max(0, 10000 - age) });
        }
      }
      received = true;
    }
    function notifyUnavailable(connection) {
      if (win.parent !== win) { try { win.parent.postMessage({ type: "dessie:buzzer:watch", code: code, phase: lastView ? lastView.phase : "lobby", connected: false, connection: connection }, win.location.origin); } catch (e) {} }
    }
    net = new win.QS.Net(code, function (message) {
      if (dead || !message || message.k !== "st" || !message.s || message.s.code !== code) { return; }
      lastSeen = Date.now(); $("watch-status").textContent = "Following the first studio"; render(project(message.s));
      if (win.parent !== win) { try { win.parent.postMessage({ type: "dessie:buzzer:watch", code: code, phase: lastView.phase }, win.location.origin); } catch (e) {} }
    }, function (state) { if (dead) { return; } $("watch-status").textContent = state === "error" ? "Connection unavailable. Check your internet." : state === "SUBSCRIBED" ? "Connected · waiting for the first studio" : "Connecting…"; if (state === "SUBSCRIBED") { net.send({ k: "hi", id: "watch_" + Math.random().toString(36).slice(2) }); } else if (state === "error") { notifyUnavailable("error"); } });
    interval = win.setInterval(function () { if (!dead && net) { net.send({ k: "hi", id: "watch" }); if (!lastSeen || Date.now() - lastSeen > 8000) { $("watch-status").textContent = "Waiting for the first studio. Keep its laptop open."; notifyUnavailable("waiting"); } } }, 5000);
    timer = win.setInterval(tick, 250);
    win.addEventListener("message", function (event) {
      if (dead || event.origin !== win.location.origin || event.source !== win.parent || !event.data || event.data.type !== "dessie:buzzer:retry") { return; }
      $("watch-status").textContent = "Reconnecting to the show…";
      if (net && net.retry) { net.retry(); }
    });
    win.addEventListener("pagehide", function () { dead = true; win.clearInterval(interval); win.clearInterval(timer); if (host) { host.stop(); } if (net && net.destroy) { net.destroy(); } else { if (net && net.bc) { net.bc.close(); } if (net && net.cl && net.ch) { net.cl.removeChannel(net.ch); } } });
    win.addEventListener("pageshow", function (event) { if (event.persisted) { win.location.reload(); } });
  }
  return { project: project, mount: mount };
}));

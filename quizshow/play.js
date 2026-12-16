/* Hit the Buzzer! phone buzzer. ES5 only. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = QS.esc, app = $("app");
  var ME = QS.store("me") || {}; if (!ME.id) { ME.id = QS.uid(); QS.store("me", ME); }
  var S = null, net = null, netCode = "", joined = false, lastSeq = -1, t0 = 0, myAns = null, lastKey = "", lastJoinTry = 0, hiI = null, wake = null, editing = false;
  var netEpoch = 0, connected = false, networkFailed = false, lastHiTry = 0, joinDeadline = 0, joinFailed = false, dead = false;
  var JOIN_WAIT = 12000, JOIN_RETRY = 2500;
  var RULE = { build: "Everyone answers. Right answer = 100 points.", fastest: "Fastest right answer scores most.", bomb: "Answer right to pass the spud on. Don't be holding it at the bang!", clock: "Points drain from 300. Be quick!", steal: "Fastest right answer robs 150 points from someone.", final: "Your points are now seconds. Answer right to stop your clock." };
  QS.injectCSS();

  function cameraInfo() { return {
    code: netCode, id: ME.id, name: ME.name || "Player", joined: !!(net && joined && !editing && S && S.code === netCode && me()), editing: editing
  }; }
  function cameraState() {
    if (!window.dispatchEvent || !window.CustomEvent) { return; }
    window.dispatchEvent(new window.CustomEvent("buzzer:state", { detail: cameraInfo() }));
  }
  function render() { try { renderGame(); } finally { cameraState(); } }
  function me() { if (!S) { return null; } for (var i = 0; i < S.players.length; i++) { if (S.players[i].id === ME.id) { return S.players[i]; } } return null; }
  function pl(id) { if (!S) { return null; } for (var i = 0; i < S.players.length; i++) { if (S.players[i].id === id) { return S.players[i]; } } return null; }
  function buzz(ms) { try { if (navigator.vibrate) { navigator.vibrate(ms || 30); } } catch (e) {} }
  function status(t) { $("status").textContent = t || ""; }
  function lockScreen() { try { if (navigator.wakeLock && !wake) { navigator.wakeLock.request("screen").then(function (w) { wake = w; w.addEventListener("release", function () { wake = null; }); }, function () {}); } } catch (e) {} }
  document.addEventListener("visibilitychange", function () {
    if (document.hidden || dead) { return; }
    if (joined) { lockScreen(); }
    if (net) { if (connected) { sendHi(); } else { net.retry(); } }
  });

  function disconnect() {
    netEpoch++; connected = false;
    clearInterval(hiI); hiI = null;
    if (net && net.destroy) { net.destroy(); }
    net = null; cameraState();
  }
  function sendHi() { if (net && connected) { lastHiTry = Date.now(); net.send({ k: "hi", id: ME.id }); } }
  function waiting() {
    lastKey = "";
    var h = '<div class="logo">HIT THE <b>BUZZER!</b></div><h2>' + (joinFailed ? "Couldn't join yet" : "Joining…") + '</h2><p class="hint">' + (joinFailed ? "The laptop hasn't confirmed your phone. Check that the show is open and both screens use code " : "Waiting for the laptop to confirm code ") + esc(netCode || ME.code) + '.</p>';
    if (joinFailed) { h += '<button class="btn" id="join-retry">Retry connection</button>'; }
    h += '<button class="btn alt" id="join-details">Change details</button>';
    app.innerHTML = h;
    if ($("join-retry")) { $("join-retry").onclick = retryJoin; }
    $("join-details").onclick = function () { joined = false; editing = true; joinDeadline = 0; joinFailed = false; renderJoin(); };
    cameraState();
  }
  function beginJoin() { joinDeadline = Date.now() + JOIN_WAIT; joinFailed = false; lastJoinTry = 0; waiting(); }
  function retryJoin() {
    beginJoin(); status("Reconnecting…");
    if (net) { connected = false; net.retry(); }
    else { connect(ME.code); }
  }
  function maintain() {
    if (dead || !net) { return; }
    var now = Date.now();
    if (connected && now - lastHiTry >= 5000) { sendHi(); }
    if (!joined || editing || me() || joinFailed) { return; }
    if (joinDeadline && now >= joinDeadline) { joinDeadline = 0; joinFailed = true; waiting(); status("Not joined. Retry the connection or change your details."); return; }
    if (connected && now - lastJoinTry >= JOIN_RETRY) { sendJoin(); }
  }

  function connect(code) {
    if (dead) { return; }
    if (net && netCode === code) { return; }
    disconnect(); netCode = code; S = null; lastSeq = -1; myAns = null; lastKey = ""; lastHiTry = 0; networkFailed = false; updateGrid();
    var epoch = netEpoch;
    status("Connecting…");
    net = new QS.Net(code, function (m) { if (!dead && epoch === netEpoch) { onMsg(m); } }, function (st) {
      if (dead || epoch !== netEpoch) { return; }
      if (st === "SUBSCRIBED") {
        connected = true; networkFailed = false; status(""); sendHi();
        if (joined && !editing) { if (joinFailed) { beginJoin(); } sendJoin(); }
      } else if (st === "error" || st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") {
        connected = false; networkFailed = true; status("Connection interrupted. Trying again…");
      }
    });
    hiI = setInterval(maintain, 1000);
  }
  function sendJoin() { if (!net || !connected || !joined || editing || joinFailed) { return; } lastJoinTry = Date.now(); net.send({ k: "join", id: ME.id, name: ME.name, ch: ME.ch }); }
  function onMsg(m) {
    if (!m) { return; }
    if (m.k === "full" && m.id === ME.id) { joined = false; editing = true; joinDeadline = 0; joinFailed = false; renderJoin("Sorry, that game is full (8 players max)."); return; }
    if (m.k !== "st" || !m.s || m.s.code !== netCode) { return; }
    S = m.s;
    if (S.q && S.ph === "q" && S.q.seq !== lastSeq) { lastSeq = S.q.seq; t0 = Date.now(); myAns = null; }
    if (!joined || editing) { updateGrid(); return; }
    if (me()) { joinDeadline = 0; joinFailed = false; if (connected) { status(""); } }
    render();
  }

  /* ---------- join screen ---------- */
  function taken(ch) { if (!S) { return false; } for (var i = 0; i < S.players.length; i++) { if (S.players[i].ch === ch && S.players[i].id !== ME.id) { return true; } } return false; }
  function renderJoin(err) {
    lastKey = "";
    var code = (ME.code || (location.hash || "").replace("#", "")).toUpperCase().slice(0, 4);
    var h = '<div class="logo">HIT THE <b>BUZZER!</b></div><label>Game code (on the TV)</label><input id="code" maxlength="4" autocomplete="off" value="' + esc(code) + '"><label>Your name</label><input id="name" maxlength="14" autocomplete="off" value="' + esc(ME.name || "") + '"><label>Pick your character</label><div class="grid" id="grid"></div><div class="err" id="err">' + esc(err || "") + '</div><button class="btn" id="go">' + (me() ? "Save" : "Join the game") + "</button>";
    app.innerHTML = h; updateGrid();
    $("code").oninput = function () {
      this.value = this.value.toUpperCase().replace(/[^A-Z]/g, "");
      if (this.value.length === 4) { connect(this.value); }
      else if (net && this.value !== netCode) { disconnect(); netCode = ""; S = null; updateGrid(); status("Enter the four-letter code from the laptop."); }
    };
    if (code.length === 4) { connect(code); }
    $("go").onclick = function () {
      var c = $("code").value.toUpperCase(), n = $("name").value.replace(/^\s+|\s+$/g, "");
      if (c.length !== 4) { $("err").textContent = "Type the 4-letter code from the TV."; return; }
      if (!n) { $("err").textContent = "Type your name."; $("name").focus(); return; }
      if (!ME.ch || taken(ME.ch)) { $("err").textContent = "Pick a character that isn't taken."; return; }
      ME.code = c; ME.name = n; QS.store("me", ME); joined = true; editing = false; connect(c); beginJoin();
      if (networkFailed && net) { connected = false; net.retry(); } else { sendJoin(); }
      lockScreen(); buzz(40);
      if (location.hash !== "#" + c) { try { history.replaceState(null, "", "#" + c); } catch (e) {} }
      if (S) { render(); }
    };
    cameraState();
  }
  function updateGrid() {
    var g = $("grid"); if (!g) { return; }
    var h = "";
    for (var i = 0; i < QS.CH.length; i++) { var c = QS.CH[i], tk = taken(c.id); h += '<button data-ch="' + c.id + '" class="' + (ME.ch === c.id ? "on" : "") + (tk ? " taken" : "") + '"' + (tk ? " disabled" : "") + '><div class="av">' + QS.charSVG(c.id, QS.PCOL[i % 8]) + "</div>" + esc(c.name) + "</button>"; }
    g.innerHTML = h;
    var bs = g.querySelectorAll("button"); for (i = 0; i < bs.length; i++) { bs[i].onclick = function () { ME.ch = this.getAttribute("data-ch"); buzz(15); updateGrid(); }; }
  }

  /* ---------- game screens ---------- */
  function header(m) { return '<div class="me" style="--pc:' + m.col + '"><div class="av">' + QS.charSVG(m.ch, m.col) + '</div><div><div class="nm">' + esc(m.name) + '</div><div style="font-size:14px;color:#cfc8ff">' + (S.rname ? esc(S.rname) : (S.cap === ME.id ? "★ Captain" : "Player")) + '</div></div><div class="sc">' + m.score + (m.clock != null && S.rt === "final" ? '<div style="font-size:15px;text-align:right">' + m.clock + "s</div>" : "") + "</div></div>"; }
  function buzzerHTML(label) { return '<div class="buzzer" id="bz">' + (label || "BUZZ!") + "</div>"; }
  function wireBuzzer() { var b = $("bz"); if (!b) { return; } var f = function (e) { if (e) { e.preventDefault(); } b.classList.add("down"); setTimeout(function () { b.classList.remove("down"); }, 150); buzz(35); net.send({ k: "bz", id: ME.id }); }; b.addEventListener("touchstart", f, { passive: false }); b.addEventListener("mousedown", f); }
  function ctl(cmd) { buzz(20); net.send({ k: "ctl", id: ME.id, cmd: cmd }); }
  function renderGame() {
    var m = me(); if (!m) { if (!joinDeadline && !joinFailed) { joinDeadline = Date.now() + JOIN_WAIT; } waiting(); return; }
    var capt = S.cap === ME.id, key = [S.ph, S.ri, S.q ? S.q.seq : "", myAns ? myAns.a : "", S.picker, S.picked, S.thief, S.bomb ? S.bomb.holder : "", m.score, m.out, m.ch, m.name, S.len, capt, S.right, m.ok, S.players.length, m.clock].join("|");
    if (key === lastKey) { return; } lastKey = key;
    var h = header(m), i;
    if (S.ph === "lobby") {
      h += "<h2>You're in! Look at the TV.</h2>" + buzzerHTML("BUZZ!") + '<p class="hint">Press the buzzer to make some noise.</p><div class="list">';
      for (i = 0; i < S.players.length; i++) { var p = S.players[i]; h += '<div><div class="av">' + QS.charSVG(p.ch, p.col) + "</div>" + esc(p.name) + "</div>"; }
      h += "</div>";
      if (capt) { h += '<label>Game length</label><div class="lens"><button data-l="short" class="' + (S.len === "short" ? "on" : "") + '">Quick</button><button data-l="std" class="' + (S.len === "std" ? "on" : "") + '">Standard</button><button data-l="long" class="' + (S.len === "long" ? "on" : "") + '">Long</button></div><button class="btn" id="start">Start the show</button>'; }
      else { h += '<p class="hint">The captain (★) starts the game.</p>'; }
      h += '<button class="btn alt" id="edit">Change name or character</button>';
      app.innerHTML = h; wireBuzzer();
      var ls = app.querySelectorAll("[data-l]"); for (i = 0; i < ls.length; i++) { ls[i].onclick = function () { ctl("len:" + this.getAttribute("data-l")); }; }
      if ($("start")) { $("start").onclick = function () { ctl("start"); }; }
      $("edit").onclick = function () { editing = true; renderJoin(); };
      return;
    }
    if (S.ph === "intro" || S.ph === "title") {
      h += '<div class="big">' + (S.ph === "intro" ? "Here we go!" : esc(S.rname)) + '</div><p class="hint" style="font-size:20px">' + (S.ph === "title" ? RULE[S.rt] : "Eyes on the TV!") + "</p>" + buzzerHTML("BUZZ!");
      if (capt) { h += '<button class="btn alt" id="skip">Skip ▶</button>'; }
      app.innerHTML = h; wireBuzzer(); if ($("skip")) { $("skip").onclick = function () { ctl("next"); }; } return;
    }
    if (S.ph === "pick") {
      var who = pl(S.picker);
      if (S.picker === ME.id && S.picked == null) {
        h += '<h2>You pick the category!</h2><div class="cats">';
        for (i = 0; i < S.pickOpts.length; i++) { h += '<button data-i="' + i + '" style="background:' + S.pickOpts[i].c + '">' + esc(S.pickOpts[i].name) + "</button>"; }
        app.innerHTML = h + "</div>";
        var cs = app.querySelectorAll("[data-i]"); for (i = 0; i < cs.length; i++) { cs[i].onclick = function () { buzz(30); net.send({ k: "pick", id: ME.id, i: +this.getAttribute("data-i") }); }; }
        return;
      }
      h += "<h2>" + esc(who ? who.name : "Someone") + (S.picked == null ? " is picking a category…" : " picked " + esc(S.pickOpts[S.picked].name) + "!") + "</h2>" + buzzerHTML("BUZZ!");
      app.innerHTML = h; wireBuzzer(); return;
    }
    if ((S.ph === "q" || S.ph === "rev") && S.q) {
      var q = S.q, el = !q.elig || q.elig.indexOf(ME.id) >= 0, rev = S.ph === "rev";
      if (S.rt === "bomb" && !el) { var hh = pl(S.bomb && S.bomb.holder); h += '<div class="big" style="font-size:34px">' + esc(hh ? hh.name : "") + " has the spud!</div>" + spud() + '<p class="hint">Shout at them. Loudly.</p>'; app.innerHTML = h; return; }
      if (m.out) { h += '<div class="big" style="font-size:38px">You\'re out!</div><p class="hint">Heckle the others. It helps.</p>' + buzzerHTML("BOO!"); app.innerHTML = h; wireBuzzer(); return; }
      h += '<div class="qt">' + esc(q.text) + '</div><div class="tbar"><i id="tb"></i></div><div class="opts">';
      for (i = 0; i < 4; i++) {
        var cls = "";
        if (rev) { cls = i === S.right ? " right" : " dim"; if (myAns && myAns.a === i) { cls += " mine"; } }
        else if (myAns) { cls = myAns.a === i ? " mine" : " dim"; }
        h += '<button class="opt' + cls + '" data-a="' + i + '" style="background:' + QS.ACOL[i] + '">' + esc(q.opts[i]) + "</button>";
      }
      h += "</div>";
      if (rev) { h += '<div class="res ' + (m.ok ? "ok" : "no") + '" style="font-size:40px;margin:8px 0 0">' + (m.ok ? "✔ " : "✘ ") + (m.pts ? (m.pts > 0 ? "+" : "") + m.pts : (m.ok ? "Right!" : (myAns ? "Wrong!" : "Too slow!"))) + "</div>"; }
      app.innerHTML = h;
      if (!rev && !myAns) {
        var os = app.querySelectorAll(".opt"); for (i = 0; i < os.length; i++) { (function (b) { var f = function (e) { if (e) { e.preventDefault(); } answer(+b.getAttribute("data-a")); }; b.addEventListener("touchstart", f, { passive: false }); b.addEventListener("mousedown", f); })(os[i]); }
      }
      var tb = $("tb"); if (tb) { if (rev || myAns) { tb.style.width = "0%"; } else { var left = Math.max(0, q.dur - (Date.now() - t0)); tb.style.width = (100 * left / q.dur) + "%"; setTimeout(function () { tb.style.transition = "width " + left + "ms linear"; tb.style.width = "0%"; }, 30); } }
      return;
    }
    if (S.ph === "rev") {
      if (S.rt === "bomb" && S.bomb) { var bh = pl(S.bomb.holder); h += '<div class="big" style="font-size:34px">' + (S.bomb.holder === ME.id ? "You've got the spud!" : esc(bh ? bh.name : "") + " has the spud!") + "</div>" + spud(); app.innerHTML = h; return; }
      h += '<div class="big">Get ready…</div>' + buzzerHTML("BUZZ!"); app.innerHTML = h; wireBuzzer(); return;
    }
    if (S.ph === "steal") {
      var th = pl(S.thief);
      if (S.thief === ME.id) {
        h += '<h2>Who are you robbing?</h2><div class="vic">';
        for (i = 0; i < S.players.length; i++) { var v = S.players[i]; if (v.id === ME.id || v.score <= 0) { continue; } h += '<button data-v="' + v.id + '"><div class="av">' + QS.charSVG(v.ch, v.col) + "</div>" + esc(v.name) + "<br>" + v.score + "</button>"; }
        app.innerHTML = h + "</div>";
        var vb = app.querySelectorAll("[data-v]"); for (i = 0; i < vb.length; i++) { vb[i].onclick = function () { buzz(50); net.send({ k: "rob", id: ME.id, v: this.getAttribute("data-v") }); }; }
        return;
      }
      h += '<div class="big" style="font-size:34px">💰 ' + esc(th ? th.name : "") + ' is choosing who to rob…</div><p class="hint">Look innocent.</p>'; app.innerHTML = h; return;
    }
    if (S.ph === "board") {
      var arr = S.players.slice().sort(function (a, b) { return b.score - a.score; }), pos = 1; for (i = 0; i < arr.length; i++) { if (arr[i].id === ME.id) { pos = i + 1; } }
      h += '<div class="big">You\'re ' + ord(pos) + '</div><p class="hint" style="font-size:20px">' + m.score + " points</p>" + buzzerHTML("BUZZ!");
      if (capt) { h += '<button class="btn alt" id="skip">Next round ▶</button>'; }
      app.innerHTML = h; wireBuzzer(); if ($("skip")) { $("skip").onclick = function () { ctl("next"); }; } return;
    }
    if (S.ph === "over") {
      var o = S.order || [], place = o.indexOf(ME.id) + 1;
      h += '<div class="big">' + (place === 1 ? "You WIN! 🏆" : "You came " + ord(place)) + "</div>" + buzzerHTML(place === 1 ? "WOO!" : "BUZZ!");
      if (capt) { h += '<button class="btn" id="again">Play again</button><button class="btn alt" id="lobby">New players</button>'; } else { h += '<p class="hint">The captain can start another game.</p>'; }
      app.innerHTML = h; wireBuzzer(); if ($("again")) { $("again").onclick = function () { ctl("again"); }; $("lobby").onclick = function () { ctl("lobby"); }; } return;
    }
    app.innerHTML = h + '<p class="hint">Eyes on the TV!</p>';
  }
  function answer(a) {
    if (myAns || !S || S.ph !== "q") { return; }
    myAns = { seq: S.q.seq, a: a }; buzz(40);
    net.send({ k: "ans", id: ME.id, seq: S.q.seq, a: a, rt: Date.now() - t0 });
    lastKey = ""; render();
  }
  function ord(n) { var s = ["th", "st", "nd", "rd"], v = n % 100; return n + (s[(v - 20) % 10] || s[v] || s[0]); }
  function spud() { return '<div class="spud"><svg viewBox="0 0 200 180"><path d="M30 110 C10 70 50 30 100 40 C150 30 196 70 176 116 C164 150 120 166 92 160 C56 158 40 140 30 110Z" fill="#c8964a" stroke="#1d1a2b" stroke-width="5"/><ellipse cx="80" cy="104" rx="10" ry="12" fill="#fff" stroke="#1d1a2b" stroke-width="3"/><ellipse cx="118" cy="104" rx="10" ry="12" fill="#fff" stroke="#1d1a2b" stroke-width="3"/><circle cx="82" cy="107" r="5" fill="#1d1a2b"/><circle cx="116" cy="107" r="5" fill="#1d1a2b"/><ellipse cx="99" cy="134" rx="9" ry="7" fill="#5a1e1e"/><path d="M120 44 C128 20 150 14 160 8" stroke="#1d1a2b" stroke-width="6" fill="none"/><circle cx="162" cy="8" r="9" fill="#ffd23f"/></svg></div>'; }

  /* ---------- start ---------- */
  var hc = (location.hash || "").replace("#", "").toUpperCase();
  if (hc.length === 4 && ME.name && ME.ch && ME.code === hc) { joined = true; connect(hc); beginJoin(); sendJoin(); lockScreen(); }
  else { if (hc.length === 4) { ME.code = hc; } renderJoin(); }
  window.addEventListener("pagehide", function () {
    dead = true; disconnect();
    if (wake && wake.release) { try { wake.release(); } catch (e) {} } wake = null;
  });
  window.addEventListener("pageshow", function () {
    if (!dead) { return; } dead = false;
    var code = netCode || ME.code; if (code && code.length === 4) { connect(code); if (joined && !editing) { beginJoin(); } }
  });
  window.QSP = { me: function () { return ME; }, state: function () { return S; }, cameraInfo: cameraInfo };
})();

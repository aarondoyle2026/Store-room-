/* Hit the Buzzer! TV / big screen. The TV runs the game; phones are buzzers. ES5 only. */
(function () {
  var $ = function (id) { return document.getElementById(id); };
  var esc = QS.esc;
  var ROUNDS = ["build", "fastest", "bomb", "clock", "steal", "final"];
  var RNAME = { build: "Easy Money", fastest: "Quick on the Draw", bomb: "Hot Spud", clock: "Beat the Clock", steal: "Daylight Robbery", final: "The Last Gasp" };
  var RSHORT = { build: "Right answer = 100 points", fastest: "Fastest right answer scores most", bomb: "Answer right to pass the spud. Don't be holding it at the bang!", clock: "Points drain from 300. Answer fast!", steal: "Fastest right answer robs 150 points", final: "Points become seconds. Answer right to stop your clock." };
  var QDUR = { build: 15000, fastest: 12000, bomb: 10000, clock: 15000, steal: 12000, final: 10000 };
  var HARDP = { build: 0.15, fastest: 0.3, bomb: 0.3, clock: 0.4, steal: 0.4, final: 0.5 };
  var LEN = { short: { q: 3, b: 1, name: "Quick" }, std: { q: 5, b: 2, name: "Standard" }, long: { q: 7, b: 3, name: "Long" } };
  var PICKROUNDS = { build: 1, fastest: 1, clock: 1, steal: 1 };
  var S = null, net = null, netState = "connecting", broadcastTimer = null, T = null, nextFn = null, tickI = null, lastTick = 0, mainKey = "";
  var OPT = QS.store("opts") || {}; if (typeof OPT.sound !== "number") { OPT.sound = OPT.sound === false ? 0 : 1; } if (typeof OPT.voice !== "number") { OPT.voice = OPT.voice === false ? 0 : 3; }
  var LVL = [0, 0.22, 0.5, 1], LNAME = ["off", "low", "medium", "high"];
  var USED = QS.store("used") || {};

  /* ---------- helpers ---------- */
  function rnd(a) { return a[Math.floor(Math.random() * a.length)]; }
  function fill(t, o) { return String(t).replace(/\{(\w)\}/g, function (m, k) { return o && o[k] != null ? o[k] : ""; }); }
  function line(key, o) { var l = LINES[key]; return fill(typeof l === "string" ? l : rnd(l), o); }
  function pl(id) { for (var i = 0; i < S.players.length; i++) { if (S.players[i].id === id) { return S.players[i]; } } return null; }
  function deck(id) { for (var i = 0; i < QDECKS.length; i++) { if (QDECKS[i].id === id) { return QDECKS[i]; } } return QDECKS[0]; }
  function shuffle(a) { for (var i = a.length - 1; i > 0; i--) { var j = Math.floor(Math.random() * (i + 1)), t = a[i]; a[i] = a[j]; a[j] = t; } return a; }
  function cap() { for (var i = 0; i < S.players.length; i++) { if (String(S.players[i].id).indexOf("bot") !== 0) { return S.players[i].id; } } return S.players.length ? S.players[0].id : null; }
  function alive() { var r = []; for (var i = 0; i < S.players.length; i++) { if (!S.players[i].out) { r.push(S.players[i]); } } return r; }
  function later(fn, ms) { clearTimeout(T); nextFn = fn; T = setTimeout(function () { nextFn = null; fn(); }, ms); }
  function rt() { return S.ri >= 0 && S.ri < ROUNDS.length ? ROUNDS[S.ri] : null; }
  function save() { QS.store("tv", S); }
  function fit() { var s = Math.min(window.innerWidth / 1600, window.innerHeight / 900); $("stage").style.transform = "scale(" + s + ")"; }
  window.addEventListener("resize", fit); fit();

  /* ---------- sound ---------- */
  var AC = null;
  var MASTER = null;
  function ac() { if (!AC) { try { AC = new (window.AudioContext || window.webkitAudioContext)(); var lp = AC.createBiquadFilter(), cp = AC.createDynamicsCompressor(); MASTER = AC.createGain(); lp.type = "lowpass"; lp.frequency.value = 3800; cp.threshold.value = -20; cp.ratio.value = 6; MASTER.connect(lp); lp.connect(cp); cp.connect(AC.destination); setVol(); } catch (e) { AC = null; } } if (AC && AC.state === "suspended") { AC.resume(); } return AC; }
  function setVol() { if (MASTER) { MASTER.gain.value = LVL[OPT.sound] * 0.7; } }
  function tone(f, d, type, vol, when, to) {
    var a = ac(); if (!a || !OPT.sound) { return; }
    var t = a.currentTime + (when || 0), o = a.createOscillator(), g = a.createGain();
    o.type = type || "sine"; o.frequency.setValueAtTime(f, t); if (to) { o.frequency.exponentialRampToValueAtTime(to, t + d); }
    g.gain.setValueAtTime(vol || 0.2, t); g.gain.exponentialRampToValueAtTime(0.0008, t + d);
    o.connect(g); g.connect(MASTER); o.start(t); o.stop(t + d + 0.02);
  }
  function noise(d, vol, when) {
    var a = ac(); if (!a || !OPT.sound) { return; }
    var n = Math.floor(a.sampleRate * d), b = a.createBuffer(1, n, a.sampleRate), ch = b.getChannelData(0);
    for (var i = 0; i < n; i++) { ch[i] = (Math.random() * 2 - 1) * Math.pow(1 - i / n, 2); }
    var s = a.createBufferSource(), g = a.createGain(); s.buffer = b; g.gain.value = vol || 0.4; s.connect(g); g.connect(MASTER); s.start(a.currentTime + (when || 0));
  }
  var SFX = {
    join: function () { tone(523, 0.09, "square", 0.12); tone(784, 0.14, "square", 0.12, 0.09); },
    lock: function () { tone(1046, 0.07, "triangle", 0.25); },
    right: function () { tone(659, 0.12, "triangle", 0.3); tone(880, 0.12, "triangle", 0.3, 0.11); tone(1318, 0.3, "triangle", 0.3, 0.22); },
    wrong: function () { tone(180, 0.45, "sawtooth", 0.18, 0, 90); },
    tick: function () { tone(1500, 0.03, "square", 0.06); },
    whoosh: function () { tone(300, 0.35, "sine", 0.15, 0, 1200); },
    boom: function () { noise(1.4, 0.7); tone(90, 1.2, "sine", 0.6, 0, 30); },
    pop: function () { noise(0.25, 0.35); tone(220, 0.3, "square", 0.15, 0, 60); },
    steal: function () { tone(900, 0.5, "sawtooth", 0.15, 0, 200); tone(1200, 0.08, "square", 0.12, 0.5); tone(1600, 0.2, "square", 0.12, 0.58); },
    fanfare: function () { var n = [523, 659, 784, 1046, 784, 1046]; for (var i = 0; i < n.length; i++) { tone(n[i], 0.22, "square", 0.14, i * 0.16); tone(n[i] / 2, 0.22, "triangle", 0.14, i * 0.16); } },
    sting: function () { tone(392, 0.15, "square", 0.12); tone(523, 0.15, "square", 0.12, 0.15); tone(659, 0.35, "square", 0.12, 0.3); }
  };
  var CSND = {
    honk: function () { tone(330, 0.15, "square", 0.2); tone(300, 0.25, "square", 0.2, 0.17); },
    disco: function () { tone(600, 0.08, "sine", 0.25); tone(900, 0.08, "sine", 0.25, 0.1); tone(1200, 0.15, "sine", 0.25, 0.2); },
    laser: function () { tone(1800, 0.3, "sawtooth", 0.12, 0, 200); },
    warble: function () { for (var i = 0; i < 6; i++) { tone(i % 2 ? 700 : 900, 0.06, "sine", 0.2, i * 0.06); } },
    arr: function () { tone(160, 0.5, "sawtooth", 0.18, 0, 110); },
    guitar: function () { tone(196, 0.5, "sawtooth", 0.15); tone(247, 0.5, "sawtooth", 0.12); tone(294, 0.5, "sawtooth", 0.1); },
    yeehaw: function () { tone(500, 0.18, "triangle", 0.25, 0, 900); tone(900, 0.3, "triangle", 0.25, 0.2, 400); },
    boing: function () { tone(150, 0.4, "sine", 0.35, 0, 600); },
    organ: function () { tone(220, 0.6, "square", 0.1); tone(277, 0.6, "square", 0.1); tone(330, 0.6, "square", 0.1); },
    whistle: function () { tone(2200, 0.12, "sine", 0.2); tone(2200, 0.35, "sine", 0.2, 0.16); },
    moo: function () { tone(140, 0.7, "sawtooth", 0.15, 0, 110); },
    horn: function () { tone(110, 0.8, "sawtooth", 0.16); tone(165, 0.8, "sawtooth", 0.1); },
    wooo: function () { tone(400, 0.9, "sine", 0.2, 0, 800); },
    ooh: function () { tone(500, 0.12, "square", 0.15); tone(700, 0.12, "square", 0.15, 0.13); tone(500, 0.12, "square", 0.15, 0.26); },
    sparkle: function () { for (var i = 0; i < 5; i++) { tone(1200 + i * 250, 0.1, "sine", 0.15, i * 0.07); } }
  };
  function charSound(ch) { var c = QS.BYID[ch]; if (c && CSND[c.sound]) { CSND[c.sound](); } }

  /* ---------- Dessie ---------- */
  var VOICE = null, typeI = null, talkT = null, moodT = null, BADV = {}, LIVEU = [], sayT = null, UNLOCKED = false;
  /* Local (on-device) voices are far more reliable than Google's online ones, which drop lines at random. */
  var MALE = /Connor|George|Ryan|Thomas|Daniel|Arthur|Oliver|Malcolm|Liam|Rishi|Aaron|Tom\b|Evan|Nathan|Alex\b|Guy|Davis|Andrew|Brian|Christopher|Eric|Roger|Male/i;
  function pickVoice() {
    if (!("speechSynthesis" in window)) { return; }
    var v = window.speechSynthesis.getVoices(), i, tests = [
      /* Dessie is an Irish man: best natural male voices first, then any male English voice */
      function (x) { return /Connor/i.test(x.name) && /en-IE/i.test(x.lang); },
      function (x) { return /en-(IE|GB)/i.test(x.lang) && /Natural|Neural|Premium|Enhanced/i.test(x.name) && MALE.test(x.name); },
      function (x) { return x.localService && /en-(IE|GB)/i.test(x.lang) && MALE.test(x.name); },
      function (x) { return /UK English Male/i.test(x.name); },
      function (x) { return /en-(IE|GB)/i.test(x.lang) && MALE.test(x.name); },
      function (x) { return /^en/i.test(x.lang) && /Natural|Neural|Premium|Enhanced/i.test(x.name) && MALE.test(x.name); },
      function (x) { return x.localService && /^en/i.test(x.lang) && MALE.test(x.name); },
      function (x) { return x.localService && /en-IE/i.test(x.lang); },
      function (x) { return x.localService && /en-GB/i.test(x.lang); },
      function (x) { return x.localService && /^en/i.test(x.lang); },
      function (x) { return /en-IE/i.test(x.lang); },
      function (x) { return /UK English Male/i.test(x.name); },
      function (x) { return /en-GB/i.test(x.lang); },
      function (x) { return /^en/i.test(x.lang); }
    ], t;
    for (t = 0; t < tests.length; t++) { for (i = 0; i < v.length; i++) { if (!BADV[v[i].name] && tests[t](v[i])) { VOICE = v[i]; return; } } }
    VOICE = null;
  }
  if ("speechSynthesis" in window) { pickVoice(); window.speechSynthesis.onvoiceschanged = pickVoice; }
  /* Browsers only allow sound after a click or key press, so unlock both on the first one. */
  var SILENT = null;
  function unlock() {
    /* iPhones mute web audio on silent unless we ask for "playback" audio */
    try { if (navigator.audioSession) { navigator.audioSession.type = "playback"; } } catch (e) {}
    if (!SILENT) { try { SILENT = new Audio("data:audio/wav;base64,UklGRigAAABXQVZFZm10IBAAAAABAAEARKwAAIhYAQACABAAZGF0YQQAAAAAAAAA"); SILENT.loop = true; SILENT.volume = 0.01; SILENT.setAttribute("playsinline", ""); var pp = SILENT.play(); if (pp && pp.catch) { pp.catch(function () {}); } } catch (e) {} }
    var a = ac(); if (a && a.state !== "running") { try { a.resume(); } catch (e) {} }
    if (a) { try { var bs = a.createBufferSource(); bs.buffer = a.createBuffer(1, 1, 22050); bs.connect(a.destination); bs.start(0); } catch (e) {} }
    if (!UNLOCKED && "speechSynthesis" in window) { UNLOCKED = true; try { var w = new SpeechSynthesisUtterance("."); w.volume = 0.01; window.speechSynthesis.speak(w); } catch (e) {} }
    soundHint();
  }
  function soundHint() { var h = $("sndHint"); if (h) { h.classList.toggle("hidden", !!(AC && AC.state === "running")); } }
  var UEV = ["pointerdown", "pointerup", "touchstart", "touchend", "click", "keydown"]; for (var ue = 0; ue < UEV.length; ue++) { document.addEventListener(UEV[ue], unlock, true); }
  document.addEventListener("visibilitychange", function () { if (!document.hidden) { if (AC && AC.state !== "running") { try { AC.resume(); } catch (e) {} } if (window.speechSynthesis) { window.speechSynthesis.resume(); } } });
  /* Chrome can get stuck in a paused state; nudge it while speaking. */
  setInterval(function () { var ss = window.speechSynthesis; if (ss && ss.speaking && !ss.paused && VOICE && !VOICE.localService) { ss.pause(); ss.resume(); } else if (ss && ss.paused) { ss.resume(); } soundHint(); }, 9000);
  function speak(text, tries) {
    var ss = window.speechSynthesis;
    try { ss.cancel(); } catch (e) {}
    clearTimeout(sayT);
    sayT = setTimeout(function () {
      var u = new SpeechSynthesisUtterance(text), started = false, used = VOICE;
      if (used) { u.voice = used; u.lang = used.lang; } else { u.lang = "en-GB"; }
      u.rate = 1.05; u.pitch = 1.05; u.volume = LVL[OPT.voice];
      u.onstart = function () { started = true; if (S && S.msg === text) { talking(true); } };
      u.onend = function () { if (S && S.msg === text) { clearTimeout(talkT); talking(false); } LIVEU.shift(); };
      u.onerror = function (e) { if (!started && e && e.error !== "interrupted" && e.error !== "canceled" && tries < 1) { if (used) { BADV[used.name] = 1; pickVoice(); } speak(text, tries + 1); } };
      LIVEU.push(u); if (LIVEU.length > 4) { LIVEU.shift(); }
      try { if (ss.paused) { ss.resume(); } ss.speak(u); } catch (e) {}
      /* If nothing has started after 2.5s, that voice is misbehaving: drop it and try once more. */
      setTimeout(function () { if (!started && tries < 1 && S.msg === text) { if (used) { BADV[used.name] = 1; pickVoice(); } speak(text, tries + 1); } }, 2500);
    }, 80);
  }
  window.__ttsDone = function () { clearTimeout(talkT); talking(false); };
  function stopVoice() { clearTimeout(sayT); stopClips(); talking(false); if (window.speechSynthesis) { window.speechSynthesis.cancel(); } if (window.AndroidTTS) { try { window.AndroidTTS.stop(); } catch (e) {} } }
  function hostEl() { return $("host").querySelector(".host"); }

  /* ---------- Dessie on the move ---------- */
  var HOME = { x: 1312, y: 120, s: 1 }, HP = { x: 1700, y: 120, s: 1 }, walkT = null, stayT = null, gestT = null, HTOK = 0, walking = false;
  function hplace(x, y, s, ms) { var e = $("host"); e.style.transition = ms ? "transform " + ms + "ms linear" : "none"; e.style.transform = "translate(" + Math.round(x) + "px," + Math.round(y) + "px) scale(" + s + ")"; }
  function atHome() { return Math.abs(HP.x - HOME.x) < 6 && Math.abs(HP.y - HOME.y) < 6; }
  function walkTo(x, y, s, cb, fast) {
    var g = hostEl(), f = $("host").querySelector(".hflip"); if (!g) { if (cb) { cb(); } return; }
    var dx = x - HP.x, dy = y - HP.y, d = Math.sqrt(dx * dx + dy * dy); clearTimeout(walkT);
    if (d < 6) { HP = { x: x, y: y, s: s }; hplace(x, y, s, 250); walkT = setTimeout(function () { if (cb) { cb(); } }, 260); return; }
    var ms = Math.round(d / (fast ? 1.5 : 0.6)) + 120;
    if (f) { f.classList.toggle("left", dx < -4); }
    walking = true; g.classList.add("walk"); $("bubble").classList.add("away");
    hplace(x, y, s, ms); HP = { x: x, y: y, s: s };
    walkT = setTimeout(function () { walking = false; g.classList.remove("walk"); if (f) { f.classList.remove("left"); } $("bubble").classList.toggle("away", !atHome()); if (cb) { cb(); } }, ms);
  }
  var GESTS = ["wave", "point", "pointup", "watch", "quiff", "shrug", "jump", "duck", "bow", "dance", "spin"];
  function gest(cls, ms) {
    var g = hostEl(); if (!g) { return; }
    for (var i = 0; i < GESTS.length; i++) { g.classList.remove(GESTS[i]); }
    void g.getBoundingClientRect(); g.classList.add(cls); clearTimeout(gestT);
    gestT = setTimeout(function () { g.classList.remove(cls); }, ms || 1800);
  }
  function hostHome(cb, fast) { HTOK++; clearTimeout(stayT); $("host").removeAttribute("data-face"); walkTo(HOME.x, HOME.y, 1, cb, fast); }
  /* walk somewhere, do a move, then come back home */
  function hostTrip(x, y, s, g, stay) {
    var tk = ++HTOK; clearTimeout(stayT); $("host").removeAttribute("data-face");
    walkTo(x, y, s, function () { if (tk !== HTOK) { return; } if (g) { gest(g, stay); } stayT = setTimeout(function () { if (tk === HTOK) { $("host").removeAttribute("data-face"); walkTo(HOME.x, HOME.y, 1); } }, stay || 1800); });
  }
  function podSpot(id) {
    var box = $("pods"), el = box && box.querySelector('[data-id="' + id + '"]'); if (!el) { return null; }
    var cx = box.offsetLeft + el.offsetLeft + el.offsetWidth / 2, s = 0.72, w = 270 * s, side = cx + 96 + w > 1590 ? -1 : 1, mid = cx + side * 150;
    return { x: mid - 135, y: 708 - 540, s: s, side: side };
  }
  function hostVisit(id, g, stay) { var p = podSpot(id); if (!p) { if (g) { gest(g, stay); } return; } hostTrip(p.x, p.y, p.s, p.side > 0 ? g : (g === "point" ? "point" : g), stay); $("host").setAttribute("data-face", p.side > 0 ? "left" : "right"); }
  function hostEnter() { HP = { x: 1700, y: HOME.y, s: 1 }; hplace(1700, HOME.y, 1, 0); setTimeout(function () { hostHome(function () { gest("wave", 1800); }); }, 400); }
  /* little bits of business when he's standing about */
  setInterval(function () {
    if (!S || walking || !hostEl() || document.hidden) { return; }
    var ph = S.ph, r = Math.random();
    if (ph === "lobby") {
      if (r < 0.3 && atHome()) { hostTrip(1190 + Math.random() * 90, 150, 0.9, rnd(["wave", "dance", "pointup", "bow"]), 1900); }
      else if (r < 0.75) { gest(rnd(["quiff", "watch", "wave", "shrug", "spin"]), 1700); }
    } else if (ph === "q") { if (r < 0.45 && atHome()) { gest(rnd(["watch", "quiff", "point"]), 1500); } }
    else if (ph === "pick" || ph === "rev" || ph === "board") { if (r < 0.35 && atHome()) { gest(rnd(["quiff", "shrug", "watch"]), 1500); } }
  }, 6500);

  function mood(m) {
    var h = hostEl(); if (!h) { return; }
    h.classList.remove("laugh", "smug", "shock", "sad"); clearTimeout(moodT);
    if (m) { h.classList.add(m); moodT = setTimeout(function () { h.classList.remove(m); }, 2600); }
  }
  function talking(on) { var h = hostEl(), box = $("host"); if (h) { h.classList.toggle("talk", !!on); } if (box && box.dessieActor) { box.dessieActor.setTalking(!!on); } }
  /* ---------- Dessie's recorded voice (voice/manifest.json, made by the "Build Dessie voice" job) ---------- */
  var VCLIPS = null, VDUR = {}, VMATCH = [], VRAW = {}, VSRC = null, VGAIN = null, VTOK = 0, VLEVEL = null;
  function reEsc(x) { return x.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"); }
  (function loadVoice() {
    try {
      var x = new XMLHttpRequest(); x.open("GET", "voice/manifest.json?host=seanie-1&v=" + Math.floor(Date.now() / 600000)); x.responseType = "json";
      x.onload = function () {
        var m = x.response; if (!m || !m.clips) { return; } VCLIPS = m.clips; VDUR = m.durations || {};
        Object.keys(m.clips).sort(function (a, b) { return b.length - a.length; }).forEach(function (t) {
          VMATCH.push({ re: new RegExp("^" + reEsc(t).replace(/\\\{[nvsc]\\\}/g, ".+?") + "\\s*"), f: m.clips[t] });
        });
        /* fetch the clips quietly in the background so they're ready when needed */
        var fs = Object.keys(m.clips).map(function (k) { return m.clips[k]; }), k = 0;
        (function next() { if (k >= fs.length) { return; } vfetch(fs[k++], function () { setTimeout(next, 120); }); })();
      };
      x.send();
    } catch (e) { }
  })();
  function vfetch(f, cb) {
    if (VRAW[f]) { cb(VRAW[f]); return; }
    var x = new XMLHttpRequest(), finished = false;
    function finish(raw) { if (!finished) { finished = true; cb(raw); } }
    try {
      x.open("GET", "voice/" + f); x.responseType = "arraybuffer"; x.timeout = 8000;
      x.onload = function () { if ((x.status === 200 || x.status === 0) && x.response && x.response.byteLength) { VRAW[f] = x.response; } finish(VRAW[f] || null); };
      x.onerror = x.ontimeout = x.onabort = function () { finish(null); }; x.send();
    } catch (e) { finish(null); }
  }
  /* split what Dessie says into recorded clips (a line can be two lines joined together) */
  function clipsFor(text) {
    if (!VMATCH.length) { return null; }
    var rest = text, out = [], i, m, guard = 0;
    while (rest && guard++ < 4) {
      for (i = 0, m = null; i < VMATCH.length; i++) { m = VMATCH[i].re.exec(rest); if (m) { out.push(VMATCH[i].f); rest = rest.slice(m[0].length); break; } }
      if (!m) { return null; }
    }
    return rest ? null : out;
  }
  /* Give automatic host cues time to finish; active question, fuse and player-choice timers stay separate. */
  function voiceDelay(minimum) {
    var clips = OPT.voice && S ? clipsFor(S.msg || "") : null, seconds = 0, i, duration;
    if (!clips || !clips.length) { return minimum; }
    for (i = 0; i < clips.length; i++) {
      duration = VDUR[clips[i]];
      if (typeof duration !== "number" || !isFinite(duration) || duration <= 0) { return minimum; }
      seconds += duration;
    }
    /* Match playback's 180ms clip gaps and allow a short fetch/decode margin. */
    return Math.max(minimum, Math.ceil(seconds * 1000) + (clips.length - 1) * 180 + 500);
  }
  function clipMotionStop() {
    clearInterval(VLEVEL); VLEVEL = null;
    var box = $("host");
    if (box && box.dessieActor) { box.dessieActor.setLevel(null); }
    talking(false);
  }
  function clipMotionStart(context, buffer, source, token) {
    clipMotionStop(); talking(true);
    var box = $("host"), actor = box && box.dessieActor;
    // Use this clip's own decoded samples, so music and sound effects do not move his mouth.
    if (!actor || !buffer.getChannelData || typeof context.currentTime !== "number") { return; }
    var samples = buffer.getChannelData(0), rate = buffer.sampleRate, started = context.currentTime;
    if (!samples || !rate) { return; }
    VLEVEL = setInterval(function () {
      if (token !== VTOK || VSRC !== source) { clipMotionStop(); return; }
      var offset = Math.max(0, Math.floor((context.currentTime - started) * rate)), sum = 0, count = 0;
      for (var i = 0; i < 128 && offset + i * 8 < samples.length; i++) { var value = samples[offset + i * 8]; sum += value * value; count++; }
      actor.setLevel(count ? Math.min(1, Math.sqrt(sum / count) * 5) : 0);
    }, 40);
  }
  function stopClips() { VTOK++; clipMotionStop(); if (VSRC) { try { VSRC.onended = null; VSRC.stop(); } catch (e) {} VSRC = null; } }
  function playClips(list, done, failed) {
    var a = ac(); if (!a) { return false; }
    if (!VGAIN) { VGAIN = a.createGain(); VGAIN.connect(a.destination); }
    VGAIN.gain.value = LVL[OPT.voice] * 1.1;
    var tok = ++VTOK, k = 0, buffers = [];
    function fail() { if (tok === VTOK) { clipMotionStop(); failed(); } }
    function next() {
      if (tok !== VTOK) { return; }
      if (k >= buffers.length) { done(); return; }
      try {
        var src = a.createBufferSource(); src.buffer = buffers[k++]; src.connect(VGAIN); VSRC = src;
        src.onended = function () { if (tok !== VTOK || VSRC !== src) { return; } VSRC = null; clipMotionStop(); setTimeout(next, 180); };
        src.start(0); clipMotionStart(a, src.buffer, src, tok);
      } catch (e) { VSRC = null; fail(); }
    }
    /* Check every clip before speaking, so a failed second clip falls back to the full line. */
    (function prepare() {
      if (tok !== VTOK) { return; }
      if (buffers.length >= list.length) { next(); return; }
      vfetch(list[buffers.length], function (raw) {
        if (tok !== VTOK) { return; }
        if (!raw) { fail(); return; }
        try {
          a.decodeAudioData(raw.slice(0), function (buf) {
            if (tok !== VTOK) { return; }
            buffers.push(buf); prepare();
          }, fail);
        } catch (e) { fail(); }
      });
    })();
    return true;
  }
  function say(text, m) {
    if (!text) { return; }
    S.msg = text; mood(m);
    S.speechSeq = (S.speechSeq || 0) + 1;
    S.speech = { key: String(Date.now()) + "_" + S.speechSeq, at: Date.now(), text: String(text).slice(0, 2000), mood: String(m || "").slice(0, 20) };
    // Joined laptop locations receive the same public line immediately, once per utterance.
    if (typeof bcast === "function" && net) { bcast(); }
    var b = $("bubble"), t = $("btext"), i = 0; b.classList.remove("hide"); clearInterval(typeI); t.textContent = "";
    typeI = setInterval(function () { i += 2; t.textContent = text.slice(0, i); if (i >= text.length) { clearInterval(typeI); } }, 28);
    talking(false); clearTimeout(talkT);
    var fallback = Math.max(1200, text.length * 62);
    stopVoice();
    var clips = OPT.voice ? clipsFor(text) : null, tok;
    function deviceVoice() {
      if (tok !== VTOK) { return; }
      clearTimeout(talkT);
      if (OPT.voice && window.AndroidTTS) {
        try { if (window.AndroidTTS.ready()) { window.AndroidTTS.speak(text.replace(/\bye\b/gi, "yeh"), 1.05, 1.0, LVL[OPT.voice]); talking(true); talkT = setTimeout(function () { talking(false); }, fallback + 2500); return; } } catch (e) {}
      }
      if (OPT.voice && "speechSynthesis" in window) {
        speak(text.replace(/\bye\b/gi, "yeh"), 0);
        talkT = setTimeout(function () { talking(false); }, fallback + 2500);
        return;
      }
      talkT = setTimeout(function () { talking(false); }, fallback);
    }
    if (clips && ac()) {
      tok = VTOK + 1;
      talkT = setTimeout(function () { talking(false); }, fallback + 8000);
      if (playClips(clips, function () { clearTimeout(talkT); talking(false); }, deviceVoice)) { return; }
    }
    tok = VTOK; deviceVoice();
  }

  /* ---------- questions ---------- */
  function makeQ(deckId, hardP) {
    var d = deck(deckId), useH = d.h && d.h.length && Math.random() < hardP, pool = useH ? d.h : d.q, k0 = d.id + (useH ? "h" : "q"), idx = -1, i, tries = 0;
    while (tries < 60) { i = Math.floor(Math.random() * pool.length); if (!USED[k0 + i]) { idx = i; break; } tries++; }
    if (idx < 0) { for (i = 0; i < pool.length; i++) { if (!USED[k0 + i]) { idx = i; break; } } }
    if (idx < 0) { for (i = 0; i < pool.length; i++) { delete USED[k0 + i]; } idx = Math.floor(Math.random() * pool.length); }
    USED[k0 + idx] = 1; QS.store("used", USED);
    var p = pool[idx].split("|"), opts = shuffle([p[1], p[2], p[3], p[4]]);
    return { text: p[0], opts: opts, right: opts.indexOf(p[1]), cat: d.name, catc: d.c, deck: d.id, hard: !!useH };
  }
  function randomDeck() { return rnd(QDECKS).id; }

  /* ---------- public state for phones ---------- */
  function pub() {
    var q = S.q, r = rt(), fin = S.final, ps = [], i, p, res;
    for (i = 0; i < S.players.length; i++) {
      p = S.players[i]; res = S.res && S.ph === "rev" ? S.res[p.id] : null;
      ps.push({ id: p.id, name: p.name, ch: p.ch, col: p.col, score: p.score, ans: !!(S.ans && S.ans[p.id]), ok: res ? res.ok : null, pts: res ? res.pts : null, out: !!p.out, clock: fin && fin.clock[p.id] != null ? Math.ceil(fin.clock[p.id] / 1000) : null });
    }
    var pk = null; if (S.pickOpts) { pk = []; for (i = 0; i < S.pickOpts.length; i++) { var d = deck(S.pickOpts[i]); pk.push({ id: d.id, name: d.name, c: d.c }); } }
    return {
      code: S.code, ph: S.ph, len: S.len, cap: cap(), ri: S.ri, rt: r, rname: r ? RNAME[r] : "", qn: S.qn, qcount: S.qcount, players: ps,
      q: q && (S.ph === "q" || S.ph === "rev") ? { seq: q.seq, text: q.text, opts: q.opts, cat: q.cat, dur: q.dur, startedAt: q.t0, elig: q.elig || null } : null,
      right: S.ph === "rev" && q ? q.right : null, picker: S.picker || null, pickOpts: pk, picked: S.picked, thief: S.ph === "steal" ? S.thief : null,
      bomb: S.bomb ? { holder: S.bomb.holder } : null, msg: S.msg || "", order: S.order || null,
      speech: S.speech ? { key: S.speech.key, at: S.speech.at, text: S.speech.text, mood: S.speech.mood } : null,
      sentAt: Date.now()
    };
  }
  function bcast() {
    if (net && net.ok) { net.send({ k: "st", s: pub() }); }
    if (/[?&]laptop=1/.test(location.search) && window.parent !== window) {
      try { window.parent.postMessage({ type: "dessie:buzzer:studio", code: S.code, phase: S.ph, connected: netState === "ready", connection: netState }, location.origin); } catch (e) {}
    }
  }
  function sync() { save(); bcast(); render(); }

  /* ---------- room ---------- */
  function newCode() { var a = "ABCDEFGHJKLMNPQRSTUVWXYZ", c = ""; for (var i = 0; i < 4; i++) { c += a.charAt(Math.floor(Math.random() * a.length)); } return c; }
  function connectionStatus(state) {
    netState = state;
    var panel = $("netStatus"), text = $("netMessage"), retry = $("netRetry");
    if (panel) { panel.classList.toggle("hidden", state === "ready"); }
    if (text) { text.textContent = state === "error" ? "Phone buzzers are offline. Check this laptop's internet, then retry." : "Connecting phone buzzers…"; }
    if (retry) { retry.hidden = state !== "error"; }
    if (S) { bcast(); }
  }
  function retryConnection() { if (net && net.retry) { connectionStatus("connecting"); net.retry(); } }
  function openRoom(code) {
    if (net && net.destroy) { net.destroy(); } clearInterval(broadcastTimer);
    connectionStatus("connecting");
    net = new QS.Net(code, onMsg, function (st) {
      if (st === "SUBSCRIBED") { connectionStatus("ready"); }
      else if (st === "error") { connectionStatus("error"); }
    });
    broadcastTimer = setInterval(bcast, 2500);
    $("jcode").textContent = code;
  }
  window.addEventListener("message", function (event) {
    if (event.origin === location.origin && event.source === window.parent && event.data && event.data.type === "dessie:buzzer:retry") { retryConnection(); }
  });
  if ($("netRetry")) { $("netRetry").onclick = retryConnection; }
  function newRoom() {
    var old = S;
    S = { v: 2, code: newCode(), ph: "lobby", len: "std", players: [], ri: -1, qn: 0, qcount: 0, seq: 0, ans: {}, msg: "" };
    if (old && old.len) { S.len = old.len; }
    openRoom(S.code); sync();
    say(rnd(LINES.open) + " " + rnd(LINES.lobby), "smug");
  }
  function resume() {
    openRoom(S.code);
    if (S.ph === "lobby") { sync(); say("Welcome back! Phones should reconnect by themselves."); return; }
    if (S.ph === "over") { sync(); return; }
    S.ri = Math.max(-1, S.ri - 1); S.final = null; S.bomb = null; for (var i = 0; i < S.players.length; i++) { S.players[i].out = false; }
    say("We're back! Picking up where we left off."); later(nextRound, voiceDelay(3500)); sync();
  }

  /* ---------- messages from phones ---------- */
  function onMsg(m) {
    if (!m || !m.k || !S) { return; }
    var p = m.id ? pl(m.id) : null;
    if (p) { p.seen = Date.now(); }
    if (m.k === "hi") { bcast(); return; }
    if (m.k === "join") { join(m); return; }
    if (m.k === "leave") { if (p && S.ph === "lobby") { S.players.splice(S.players.indexOf(p), 1); sync(); } return; }
    if (m.k === "bz") { if (p) { charSound(p.ch); react(p.id, "buzz", 700); } return; }
    if (m.k === "ans") { onAns(m); return; }
    if (m.k === "pick") { if (S.ph === "pick" && m.id === S.picker && S.picked == null) { choose(+m.i); } return; }
    if (m.k === "rob") { if (S.ph === "steal" && m.id === S.thief) { var v = pl(m.v); if (v && v.id !== S.thief) { doSteal(v); } } return; }
    if (m.k === "ctl" && m.id === cap()) { control(m.cmd); }
  }
  function control(cmd) {
    if (cmd === "start" && S.ph === "lobby") { startGame(); }
    else if (cmd === "next") { skip(); }
    else if (cmd === "again" && S.ph === "over") { playAgain(); }
    else if (cmd === "lobby" && S.ph === "over") { toLobby(); }
    else if (cmd && cmd.indexOf("len:") === 0 && S.ph === "lobby" && LEN[cmd.slice(4)]) { S.len = cmd.slice(4); sync(); }
  }
  function takenCh(ch, id) { for (var i = 0; i < S.players.length; i++) { if (S.players[i].ch === ch && S.players[i].id !== id) { return true; } } return false; }
  function join(m) {
    var p = pl(m.id), name = String(m.name || "Player").slice(0, 14), i;
    if (p) {
      p.name = name;
      if (m.ch && QS.BYID[m.ch] && !takenCh(m.ch, p.id)) { p.ch = m.ch; }
      sync(); react(p.id, "buzz", 700); return;
    }
    if (S.players.length >= 8) { if (net) { net.send({ k: "full", id: m.id }); } return; }
    var ch = m.ch && QS.BYID[m.ch] && !takenCh(m.ch, null) ? m.ch : null;
    if (!ch) { for (i = 0; i < QS.CH.length; i++) { if (!takenCh(QS.CH[i].id, null)) { ch = QS.CH[i].id; break; } } }
    var used = {}, ci = 0; for (i = 0; i < S.players.length; i++) { used[S.players[i].ci] = 1; } while (used[ci]) { ci++; }
    p = { id: m.id, name: name, ch: ch, ci: ci, col: QS.PCOL[ci], score: 0, out: false, seen: Date.now() };
    if (S.final) { p.out = true; S.final.clock[p.id] = 0; }
    S.players.push(p);
    SFX.join(); setTimeout(function () { charSound(p.ch); }, 250);
    sync(); react(p.id, "happy", 1600);
    if (S.ph === "lobby") { setTimeout(function () { hostVisit(p.id, "wave", 1800); }, 150); }
    if (S.ph === "lobby") { say(line("joined", { n: name }) + (S.players.length === 1 ? " You're the captain, so your phone has the Start button." : ""), "smug"); }
  }

  /* ---------- game flow ---------- */
  function startGame() {
    if (!S.players.length) { say(/[?&]local=1/.test(location.search) ? "Join on the buzzer underneath first, then press Start the show on it." : "We need at least one player! Scan the code on your phone.", "shock"); return; }
    if (/[?&]local=1/.test(location.search) && !S.players.filter(function (p) { return !isBot(p.id); }).length) { return; }
    for (var i = 0; i < S.players.length; i++) { S.players[i].score = 0; S.players[i].out = false; }
    S.ri = -1; S.order = null; S.final = null; S.bomb = null;
    S.ph = "intro"; say(rnd(LINES.start), "laugh"); SFX.fanfare(); sync(); hostTrip(560, 140, 1, "bow", 1500);
    later(nextRound, voiceDelay(3500));
  }
  function nextRound() {
    S.ri++; S.res = null; S.q = null; S.ans = {}; S.bomb = null; S.picker = null; S.pickOpts = null; S.picked = null;
    if (S.ri >= ROUNDS.length) { return over(); }
    var r = rt(); S.qn = 0; S.qcount = r === "bomb" ? LEN[S.len].b : r === "final" ? 0 : LEN[S.len].q;
    S.ph = "title"; SFX.sting(); say(LINES.round[r], r === "bomb" ? "laugh" : "smug"); sync(); hostTrip(-10, 150, 0.75, r === "final" ? "pointup" : "dance", r === "final" ? 4200 : 3000);
    later(afterTitle, voiceDelay(r === "final" ? 11500 : 9500));
  }
  function afterTitle() { var r = rt(); if (PICKROUNDS[r]) { startPick(); } else if (r === "bomb") { startBomb(); } else { startFinal(); } }
  function skip() { if (nextFn && (S.ph === "title" || S.ph === "board" || S.ph === "intro")) { clearTimeout(T); var f = nextFn; nextFn = null; stopVoice(); f(); } }

  function startPick() {
    if (!atHome()) { hostHome(null, true); }
    var low = null, i, cands = [];
    for (i = 0; i < S.players.length; i++) { if (low === null || S.players[i].score < low) { low = S.players[i].score; } }
    for (i = 0; i < S.players.length; i++) { if (S.players[i].score === low) { cands.push(S.players[i]); } }
    var who = rnd(cands), ids = shuffle(QDECKS.map(function (d) { return d.id; })), opts = [];
    for (i = 0; i < ids.length && opts.length < 3; i++) { if (ids[i] !== S.cat) { opts.push(ids[i]); } }
    S.picker = who.id; S.pickOpts = opts; S.picked = null; S.ph = "pick";
    say(line("pick", { n: who.name })); sync();
    later(function () { choose(Math.floor(Math.random() * 3)); }, 14000);
  }
  function choose(i) {
    if (!(i >= 0 && i < 3)) { return; }
    clearTimeout(T); nextFn = null; S.picked = i; S.cat = S.pickOpts[i]; SFX.lock();
    say(line("picked", { c: deck(S.cat).name }), "smug"); sync();
    later(askQ, voiceDelay(2600));
  }

  function askQ() {
    var r = rt(), q = makeQ(r === "bomb" || r === "final" ? randomDeck() : S.cat, HARDP[r]);
    S.seq = (S.seq || 0) + 1; q.seq = S.seq; q.dur = QDUR[r]; q.t0 = Date.now();
    if (r === "bomb") { q.elig = [S.bomb.holder]; }
    if (r === "final") { q.elig = alive().map(function (p) { return p.id; }); S.final.stop = {}; if (S.qn === 8) { setTimeout(function () { say("Double time! From now on the clocks run twice as fast!", "laugh"); }, 300); } }
    if (r !== "bomb") { S.qn++; }
    S.q = q; S.ans = {}; S.res = null; S.ph = "q"; mainKey = ""; if (!atHome()) { hostHome(null, true); }
    SFX.whoosh(); sync();
    startTick();
    later(endQ, q.dur + 700);
  }
  function eligible(id) { var q = S.q; if (!q.elig) { return true; } return q.elig.indexOf(id) >= 0; }
  function onAns(m) {
    if (S.ph !== "q" || !S.q || m.seq !== S.q.seq) { return; }
    var p = pl(m.id); if (!p || S.ans[p.id] || !eligible(p.id) || p.out) { return; }
    var a = +m.a; if (!(a >= 0 && a < 4)) { return; }
    var r = Math.max(0, Math.min(S.q.dur, +m.rt || (Date.now() - S.q.t0)));
    S.ans[p.id] = { a: a, rt: r }; SFX.lock(); react(p.id, "buzz", 600);
    var kind = rt();
    if (kind === "final" && a === S.q.right) { S.final.stop[p.id] = true; }
    if (kind === "bomb") { sync(); clearTimeout(T); later(endQ, 350); return; }
    var all = true, el = S.q.elig || S.players.map(function (x) { return x.id; });
    for (var i = 0; i < el.length; i++) { var pp = pl(el[i]); if (pp && !pp.out && !S.ans[el[i]]) { all = false; } }
    sync();
    if (all) { clearTimeout(T); later(endQ, 600); }
  }
  var agesSeq = -1;
  function startTick() {
    clearInterval(tickI); lastTick = Date.now(); var lastSec = -1;
    tickI = setInterval(function () {
      if (S.ph !== "q") { clearInterval(tickI); return; }
      var now = Date.now(), dt = now - lastTick, el = now - S.q.t0, left = Math.max(0, S.q.dur - el), sec = Math.ceil(left / 1000); lastTick = now;
      var f = $("tfill"); if (f) { f.style.width = (100 * left / S.q.dur) + "%"; }
      var ts = $("tsec"); if (ts) { ts.textContent = rt() === "clock" ? Math.max(0, Math.round(30 * left / S.q.dur) * 10) + " pts" : sec + "s"; }
      if (sec !== lastSec && sec <= 5 && sec > 0) { SFX.tick(); } lastSec = sec;
      if (el > S.q.dur * 0.55 && agesSeq !== S.q.seq && !Object.keys(S.ans || {}).length && rt() !== "final") { agesSeq = S.q.seq; say(rnd(LINES.ages), "smug"); gest("watch", 2500); }
      var r = rt();
      if (r === "bomb" && S.bomb) { S.bomb.fuse -= dt; if (Math.random() < 0.25) { tone(2400, 0.015, "square", 0.04); } if (S.bomb.fuse <= 0) { clearInterval(tickI); clearTimeout(T); explode(); } }
      if (r === "final" && S.final) { finalTick(dt); }
    }, 100);
  }
  function finalTick(dt) {
    var a = alive(), changed = false, i, p;
    for (i = 0; i < a.length; i++) {
      p = a[i]; if (S.final.stop[p.id]) { continue; }
      S.final.clock[p.id] = Math.max(0, S.final.clock[p.id] - dt * (S.qn > 8 ? 2 : 1));
      var el = document.querySelector('.pod[data-id="' + p.id + '"] .clock'); if (el) { el.textContent = Math.ceil(S.final.clock[p.id] / 1000) + "s"; }
      if (S.final.clock[p.id] <= 0) { p.out = true; S.final.order.push(p.id); changed = true; SFX.pop(); react(p.id, "out", 0); say(line("out", { n: p.name }), "laugh"); }
    }
    if (changed) {
      sync();
      if (alive().length <= 1) { clearInterval(tickI); clearTimeout(T); later(finishFinal, 2500); return; }
      var all = true, b = alive(); for (i = 0; i < b.length; i++) { if (!S.final.stop[b[i].id]) { all = false; } }
      if (all) { clearTimeout(T); later(endQ, 600); }
    } else {
      var allStop = true, c = alive(); for (i = 0; i < c.length; i++) { if (!S.final.stop[c[i].id]) { allStop = false; } }
      if (allStop && c.length) { clearInterval(tickI); clearTimeout(T); later(endQ, 600); }
    }
  }
  function endQ() {
    clearInterval(tickI);
    if (S.ph !== "q") { return; }
    var r = rt(), q = S.q, res = {}, rights = [], wrongs = 0, answered = 0, i, p, a;
    for (i = 0; i < S.players.length; i++) {
      p = S.players[i]; a = S.ans[p.id]; if (!eligible(p.id) || p.out && r === "final" && !a) { continue; }
      if (a) { answered++; if (a.a === q.right) { rights.push({ p: p, rt: a.rt }); } else { wrongs++; res[p.id] = { ok: false, pts: 0 }; } }
      else { res[p.id] = { ok: false, pts: 0, none: true }; }
    }
    rights.sort(function (x, y) { return x.rt - y.rt; });
    if (r === "bomb") { return endBombQ(rights.length > 0); }
    var rankPts = [200, 150, 100];
    for (i = 0; i < rights.length; i++) {
      var pts = 0, x = rights[i];
      if (r === "build") { pts = 100; }
      else if (r === "fastest") { pts = i < 3 ? rankPts[i] : 50; }
      else if (r === "clock") { pts = Math.max(10, Math.round(30 * (1 - x.rt / q.dur)) * 10); }
      else if (r === "steal") { pts = 50; }
      x.p.score += pts; res[x.p.id] = { ok: true, pts: pts };
    }
    S.res = res; S.ph = "rev"; S.thief = null;
    if (rights.length) { SFX.right(); } else { SFX.wrong(); }
    for (var id in res) { if (res.hasOwnProperty(id)) { react(id, res[id].ok ? "happy" : "sad", 1800); } }
    var el = q.elig ? q.elig.length : S.players.length;
    if (atHome()) { gest(!answered ? "watch" : !rights.length ? "shrug" : rights.length === el && el > 1 ? "jump" : "point", 1700); }
    if (r === "final") { say(rights.length ? line(rights.length === 1 ? "oneRight" : "someRight", { n: rights[0].p.name }) : rnd(LINES.noneRight), rights.length ? "smug" : "laugh"); }
    else if (!answered) { say(rnd(LINES.slow), "shock"); }
    else if (!rights.length) { var wr0 = wrongOnes(res); say(wr0.length && Math.random() < 0.5 ? line("wrong", { n: rnd(wr0).name }) : rnd(LINES.noneRight), "laugh"); }
    else if (rights.length === el && el > 1) { say(rnd(LINES.allRight), "shock"); }
    else if (r === "fastest" || r === "clock") { say(line("fastest", { n: rights[0].p.name }), "smug"); }
    else if (wrongOnes(res).length && Math.random() < 0.45) { say(line("wrong", { n: rnd(wrongOnes(res)).name }), "laugh"); }
    else if (Math.random() < 0.4) { say(line("right", { n: rnd(rights).p.name }), "smug"); }
    else if (rights.length === 1 && el > 1) { say(line("oneRight", { n: rights[0].p.name }), "smug"); }
    else { say(line("someRight", { n: rights[0].p.name })); }
    if (r === "steal" && rights.length) { var t = rights[0].p, vs = victims(t.id); if (vs.length) { S.thief = t.id; } }
    sync();
    if (r === "final") {
      if (alive().length <= 1) { return later(finishFinal, 3000); }
      if (S.qn >= 25) { return later(finishFinal, 3000); }
      return later(askQ, 3800);
    }
    later(function () { if (S.thief) { startSteal(); } else { nextQ(); } }, voiceDelay(4500));
  }
  /* players who answered and got it wrong */
  function wrongOnes(res) { var o = [], k; for (k in S.ans) { if (S.ans.hasOwnProperty(k) && !(res[k] && res[k].ok) && pl(k)) { o.push(pl(k)); } } return o; }
  function nextQ() { if (S.qn >= S.qcount) { endRound(); } else { askQ(); } }
  function endRound() {
    S.ph = "board"; S.res = null; S.q = null;
    var srt = S.players.slice().sort(function (a, b) { return b.score - a.score; }), top = srt[0], last = srt[srt.length - 1], prev = S.prevRank || {}, cb = null, i;
    for (i = 0; i < srt.length; i++) { if (prev[srt[i].id] != null && prev[srt[i].id] - i >= 2) { cb = srt[i]; } }
    S.prevRank = {}; for (i = 0; i < srt.length; i++) { S.prevRank[srt[i].id] = i; }
    if (top && srt.length > 1 && srt[1].score === top.score && top.score > 0) { say(line("boardTie", { n: top.name, v: srt[1].name })); setTimeout(function () { hostVisit(top.id, "point", 2200); }, 300); }
    else if (cb) { say(line("comeback", { n: cb.name })); setTimeout(function () { hostVisit(cb.id, "wave", 2200); }, 300); }
    else if (srt.length >= 3 && last.score < top.score && Math.random() < 0.35) { say(line("boardLast", { n: last.name })); setTimeout(function () { hostVisit(last.id, "shrug", 2200); }, 300); }
    else if (top) { say(line("board", { n: top.name, s: top.score })); setTimeout(function () { hostVisit(top.id, "point", 2200); }, 300); }
    sync(); later(nextRound, voiceDelay(7500));
  }

  /* steal */
  function victims(tid) { var r = []; for (var i = 0; i < S.players.length; i++) { if (S.players[i].id !== tid && S.players[i].score > 0) { r.push(S.players[i]); } } return r; }
  function startSteal() {
    var t = pl(S.thief); if (!t) { return nextQ(); }
    S.ph = "steal"; say(line("steal", { n: t.name }), "smug"); sync(); hostVisit(t.id, "point", 2200);
    later(function () { var v = victims(t.id).sort(function (a, b) { return b.score - a.score; })[0]; if (v) { doSteal(v); } else { nextQ(); } }, 12000);
  }
  function doSteal(v) {
    var t = pl(S.thief); if (!t || S.ph !== "steal") { return; }
    clearTimeout(T); nextFn = null;
    var amt = Math.min(150, v.score); v.score -= amt; t.score += amt; S.ph = "rev"; S.res = {}; S.res[t.id] = { ok: true, pts: amt }; S.res[v.id] = { ok: false, pts: -amt };
    SFX.steal(); react(t.id, "happy", 1800); react(v.id, "sad", 1800); say(line("stole", { n: t.name, v: v.name }), "laugh"); hostVisit(v.id, "shrug", 1300);
    S.thief = null; sync(); later(nextQ, voiceDelay(3800));
  }

  /* hot spud */
  function nextActive(id) { var i = 0; for (; i < S.players.length; i++) { if (S.players[i].id === id) { break; } } return S.players[(i + 1) % S.players.length].id; }
  function startBomb() { S.qn = 0; newBomb(rnd(S.players).id); }
  function newBomb(holder) {
    S.qn++; S.bomb = { holder: holder, fuse: (window.QS_FUSE || 22000) + Math.random() * (window.QS_FUSE ? 1000 : 20000) }; S.ph = "rev"; S.q = null; S.res = null; mainKey = "";
    say(line("bombStart", { n: pl(holder).name }), "laugh"); sync();
    later(askQ, 3000);
  }
  function endBombQ(ok) {
    var h = pl(S.bomb.holder); S.ph = "rev"; S.res = {};
    if (ok) {
      S.res[h.id] = { ok: true, pts: 0 }; SFX.right(); react(h.id, "happy", 1200);
      if (S.players.length > 1) { S.bomb.holder = nextActive(h.id); } say(line("bombPass", { n: pl(S.bomb.holder).name })); gest("point", 1300);
    } else { S.res[h.id] = { ok: false, pts: 0 }; SFX.wrong(); react(h.id, "sad", 1200); say(line("bombKeep", { n: h.name }), "laugh"); }
    sync(); later(askQ, 1900);
  }
  function explode() {
    var h = pl(S.bomb.holder); S.ph = "rev"; S.res = {};
    var lost = Math.min(200, h.score); h.score -= lost; S.res[h.id] = { ok: false, pts: -lost };
    SFX.boom(); var b = $("boom"); b.classList.remove("on"); void b.offsetWidth; b.classList.add("on");
    react(h.id, "sad", 2500); say(line("boom", { n: h.name }), "laugh"); sync(); gest("duck", 1500);
    later(function () { if (S.qn >= S.qcount) { endRound(); } else { newBomb(nextActive(h.id)); } }, voiceDelay(5200));
  }

  /* the last gasp */
  function startFinal() {
    S.final = { clock: {}, stop: {}, order: [] }; S.qn = 0;
    for (var i = 0; i < S.players.length; i++) { var p = S.players[i]; p.out = false; S.final.clock[p.id] = Math.max(8000, Math.min(40000, Math.round(p.score / 60) * 1000)); }
    S.ph = "rev"; S.q = null; S.res = null; say(rnd(LINES.finalStart)); sync();
    later(askQ, voiceDelay(4500));
  }
  function finishFinal() {
    clearInterval(tickI);
    var a = alive().sort(function (x, y) { return S.final.clock[y.id] - S.final.clock[x.id]; }), order = [], i;
    for (i = 0; i < a.length; i++) { order.push(a[i].id); }
    for (i = S.final.order.length - 1; i >= 0; i--) { if (order.indexOf(S.final.order[i]) < 0) { order.push(S.final.order[i]); } }
    S.order = order; over();
  }
  function over() {
    clearInterval(tickI);
    if (!S.order) { S.order = S.players.slice().sort(function (a, b) { return b.score - a.score; }).map(function (p) { return p.id; }); }
    S.ph = "over"; S.q = null; S.res = null; var w = pl(S.order[0]);
    SFX.fanfare(); confetti(); if (w) { react(w.id, "happy", 4000); say(line("win", { n: w.name }), "laugh"); }
    hostHome(function () { gest("dance", 4500); setTimeout(function () { if (S.ph === "over") { gest("bow", 1600); } }, 4700); });
    sync(); setTimeout(function () { if (S.ph === "over") { say(rnd(LINES.outro) + " " + rnd(LINES.again)); } }, voiceDelay(9000));
  }
  function playAgain() { S.prevRank = null; for (var i = 0; i < S.players.length; i++) { S.players[i].score = 0; S.players[i].out = false; } S.order = null; S.final = null; startGame(); }
  function toLobby() { S.prevRank = null; clearTimeout(T); clearInterval(tickI); nextFn = null; for (var i = 0; i < S.players.length; i++) { S.players[i].score = 0; S.players[i].out = false; } S.order = null; S.final = null; S.bomb = null; S.ri = -1; S.ph = "lobby"; S.q = null; S.res = null; sync(); say(rnd(LINES.lobby)); hostHome(); }

  /* ---------- rendering ---------- */
  var reacts = {};
  function react(id, cls, ms) {
    var el = document.querySelector('.pod[data-id="' + id + '"] .ch'); if (!el) { return; }
    el.classList.remove("buzz", "happy", "sad"); void el.getBoundingClientRect();
    el.classList.add(cls); clearTimeout(reacts[id + cls]);
    if (ms) { reacts[id + cls] = setTimeout(function () { el.classList.remove(cls); }, ms); }
  }
  function renderPods() {
    var box = $("pods"), have = {}, i, el, p, kids = box.children;
    for (i = kids.length - 1; i >= 0; i--) { if (!pl(kids[i].getAttribute("data-id"))) { box.removeChild(kids[i]); } }
    for (i = 0; i < kids.length; i++) { have[kids[i].getAttribute("data-id")] = kids[i]; }
    for (i = 0; i < S.players.length; i++) {
      p = S.players[i]; el = have[p.id];
      if (!el || el.getAttribute("data-ch") !== p.ch) {
        var nu = document.createElement("div"); nu.className = "pod" + (el ? "" : " new"); nu.setAttribute("data-id", p.id); nu.setAttribute("data-ch", p.ch);
        nu.innerHTML = '<div class="res"></div><div class="clock"></div><div class="av">' + QS.charSVG(p.ch, p.col) + '</div><div class="base"></div><div class="lamp"></div><div class="nm"></div><div class="sc"></div>';
        if (el) { box.replaceChild(nu, el); } else { box.appendChild(nu); }
        el = nu;
      }
      if (box.children[i] !== el) { box.insertBefore(el, box.children[i]); }
      el.style.setProperty("--pc", p.col);
      el.querySelector(".nm").textContent = p.name; el.querySelector(".sc").textContent = p.score;
      el.classList.toggle("cap", i === 0); el.classList.toggle("lit", S.ph === "q" && !!S.ans[p.id]);
      el.classList.toggle("hold", !!(S.bomb && S.bomb.holder === p.id && (S.ph === "q" || S.ph === "rev")));
      el.classList.toggle("gone", !!p.out);
      var ch = el.querySelector(".ch"); if (ch) { ch.classList.toggle("out", !!p.out); }
      var rs = el.querySelector(".res"), r = S.ph === "rev" && S.res ? S.res[p.id] : null;
      rs.className = "res" + (r ? " show " + (r.ok ? "ok" : "no") : "");
      rs.textContent = r ? (r.pts ? (r.pts > 0 ? "+" + r.pts : String(r.pts)) : (r.ok ? "✔" : "✘")) : "";
      var ck = el.querySelector(".clock"); ck.textContent = S.final && S.final.clock[p.id] != null && rt() === "final" && S.ph !== "over" ? Math.ceil(S.final.clock[p.id] / 1000) + "s" : "";
    }
  }
  function playURL() { return location.href.replace(/[#?].*$/, "").replace(/[^\/]*$/, "") + "play.html?v=laptop-show-1" + (/[?&]laptop=1/.test(location.search) ? "&screen=laptop" : "") + (/[?&]local=1/.test(location.search) ? "&local=1" : "") + "#" + S.code; }
  function renderMain(force) {
    var m = $("main"), r = rt(), key = S.ph + "|" + (S.q ? S.q.seq : "") + "|" + S.picked + "|" + S.thief + "|" + S.ri + "|" + S.len + "|" + (S.bomb ? S.bomb.holder : "");
    if (!force && key === mainKey && S.ph !== "lobby") { return; }
    if (S.ph === "lobby" && key === mainKey && $("lobby")) { return; }
    mainKey = key; var h = "", i;
    var bgn = S.ph === "intro" || S.ph === "over" ? "crowd" : "stage", bge = $("bg");
    if (bge && bge.getAttribute("data-bg") !== bgn) { bge.setAttribute("data-bg", bgn); bge.style.backgroundImage = "url(bg/" + bgn + ".jpg)"; }
    if (S.ph === "lobby") {
      m.className = "";
      var u = playURL().replace(/^https?:\/\//, "").replace(/#.*$/, "").replace(/\.html$/, "");
      h = '<div class="card" id="panel"><div id="lobby"><div id="qr"></div><div><div class="sub">Scan with your phone camera, or go to</div><div class="url">' + esc(u) + '</div><div class="sub" style="margin-top:6px">and enter the code</div><div class="code">' + esc(S.code) + '</div>';
      h += '<div class="lens">'; for (var k in LEN) { if (LEN.hasOwnProperty(k)) { h += '<button data-len="' + k + '" class="' + (S.len === k ? "on" : "") + '">' + LEN[k].name + "</button>"; } }
      h += '</div><div style="margin-top:16px;display:flex;align-items:center;gap:18px"><button class="btn go" id="tvStart">Start the show</button><span class="sub" style="font-size:22px">' + (/[?&]laptop=1/.test(location.search) ? "Players answer on their phones" : "or the captain (★) taps Start on their phone") + '</span></div></div></div></div>';
      m.innerHTML = h;
      var qr = $("qr");
      if (window.QRCode) { try { new QRCode(qr, { text: playURL(), width: 300, height: 300, colorDark: "#1d1a2b", colorLight: "#ffffff", correctLevel: QRCode.CorrectLevel.M }); } catch (e) { qr.textContent = S.code; } } else { qr.innerHTML = '<div style="color:#1d1a2b;font-size:90px;font-weight:800">' + esc(S.code) + "</div>"; }
      var bs = m.querySelectorAll("[data-len]"); for (i = 0; i < bs.length; i++) { bs[i].onclick = function () { S.len = this.getAttribute("data-len"); mainKey = ""; sync(); }; }
      $("tvStart").onclick = function () { ac(); startGame(); };
      return;
    }
    if (S.ph === "intro") { m.innerHTML = '<div class="card" id="panel" style="display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center"><div class="big" style="font-size:96px">Let\'s play!</div><div class="sub" style="margin-top:18px">' + S.players.length + " player" + (S.players.length === 1 ? "" : "s") + " · " + LEN[S.len].name + " game</div></div>"; return; }
    if (S.ph === "title") {
      m.innerHTML = '<div class="card" id="panel" style="display:flex;flex-direction:column;justify-content:center;align-items:center;text-align:center"><div class="sub" style="color:#ffd23f">Round ' + (S.ri + 1) + " of " + ROUNDS.length + '</div><div class="big" style="font-size:110px;margin:10px 0 20px">' + RNAME[r] + '</div><div class="sub">' + RSHORT[r] + "</div>" + (r === "bomb" ? spudSVG(false, "width:200px;margin-top:16px") : "") + "</div>";
      return;
    }
    if (S.ph === "pick") {
      var who = pl(S.picker);
      h = '<div class="card" id="panel"><div class="sub" style="text-align:center">' + RNAME[r] + '</div><div class="big" style="text-align:center;font-size:54px;margin-top:8px">' + esc(who ? who.name : "") + (S.picked == null ? " is picking a category…" : " picked!") + '</div><div class="cats">';
      for (i = 0; i < S.pickOpts.length; i++) { var d = deck(S.pickOpts[i]); h += '<div class="cat' + (S.picked === i ? " pick" : S.picked != null ? " dim" : "") + '" style="background:' + d.c + '">' + esc(d.name) + "</div>"; }
      m.innerHTML = h + "</div></div>"; return;
    }
    if (S.ph === "steal") {
      var t = pl(S.thief), vs = victims(S.thief);
      h = '<div class="card" id="panel" style="text-align:center"><div class="big" style="font-size:70px;margin-top:10px">💰 ' + esc(t ? t.name : "") + '</div><div class="sub" style="margin:10px 0 24px">is choosing who to rob…</div><div style="display:flex;gap:20px;justify-content:center">';
      for (i = 0; i < vs.length; i++) { h += '<div class="vav">' + QS.charSVG(vs[i].ch, vs[i].col, "sad") + '<div class="sub" style="font-size:24px">' + esc(vs[i].name) + "<br>" + vs[i].score + "</div></div>"; }
      m.innerHTML = h + "</div></div>"; return;
    }
    if (S.ph === "board") {
      var arr = S.players.slice().sort(function (a, b) { return b.score - a.score; }), mx = Math.max(1, arr.length ? arr[0].score : 1);
      h = '<div class="card" id="panel"><div class="big" style="font-size:54px">Scores after ' + RNAME[r] + '</div><div class="lb">';
      for (i = 0; i < arr.length; i++) { h += '<div class="lbr" style="--pc:' + arr[i].col + '"><div class="ix">' + (i + 1) + '</div><div class="mini">' + QS.charSVG(arr[i].ch, arr[i].col, i === 0 ? "happy" : "") + '</div><div class="bar" data-w="' + Math.round(560 * arr[i].score / mx) + '" style="width:12px"></div><div class="t">' + esc(arr[i].name) + " · " + arr[i].score + "</div></div>"; }
      m.innerHTML = h + "</div></div>";
      setTimeout(function () { var bs = m.querySelectorAll(".bar"); for (var j = 0; j < bs.length; j++) { bs[j].style.width = bs[j].getAttribute("data-w") + "px"; } }, 80);
      return;
    }
    if (S.ph === "over") {
      var o = S.order || [], places = [1, 0, 2], hts = [60, 96, 36];
      h = '<div class="card" id="panel"><div class="big" style="text-align:center;font-size:58px;padding-right:200px;padding-left:200px">' + esc(pl(o[0]) ? pl(o[0]).name : "") + ' wins!</div><div class="podium">';
      for (i = 0; i < 3; i++) { var pp = pl(o[places[i]]); if (!pp) { continue; } h += '<div class="pl"><div class="av2">' + QS.charFull(pp.ch, places[i] === 0 ? "happy" : "") + '</div><div class="n">' + esc(pp.name) + " · " + pp.score + '</div><div class="blk" style="height:' + hts[i] + 'px">' + (places[i] + 1) + "</div></div>"; }
      h += '</div><div style="position:absolute;right:20px;top:18px;display:flex;flex-direction:column;gap:10px"><button class="btn go" id="tvAgain" style="font-size:26px;padding:6px 22px">Play again</button><button class="btn" id="tvLobby" style="font-size:20px;padding:4px 16px">New players</button></div></div>';
      m.innerHTML = h; $("tvAgain").onclick = playAgain; $("tvLobby").onclick = toLobby; return;
    }
    if ((S.ph === "q" || S.ph === "rev") && S.q) {
      var q = S.q, rev = S.ph === "rev";
      h = '<div class="card" id="qcard"><div id="qcat" style="background:' + (q.catc || "#ffd23f") + '">' + esc(q.cat) + (q.hard ? " · harder" : "") + '</div><div id="qnum">' + qLabel() + '</div><div id="qtext">' + esc(q.text) + '</div></div><div id="tbar"><div id="tfill" style="width:' + (rev ? 0 : 100) + '%"></div></div>';
      for (i = 0; i < 4; i++) {
        var cls = rev ? (i === q.right ? " right" : " dim") : "", who2 = "";
        if (rev) { for (var j = 0; j < S.players.length; j++) { var a = S.ans[S.players[j].id]; if (a && a.a === i) { who2 += "<div>" + QS.charSVG(S.players[j].ch, S.players[j].col, i === q.right ? "happy" : "sad") + "</div>"; } } }
        h += '<div class="ans' + cls + '" style="--ac:' + QS.ACOL[i] + '"><div class="dot"></div>' + esc(q.opts[i]) + '<div class="who">' + who2 + "</div></div>";
      }
      if (r !== "bomb") { h += '<div id="tsec"></div>'; }
      m.innerHTML = h;
      m.className = r === "bomb" ? "bombq" : ""; if (r === "bomb") { var sp = document.createElement("div"); sp.id = "spud"; sp.innerHTML = spudSVG(true); m.appendChild(sp); }
      return;
    }
    if (r === "bomb" && S.bomb) { var hh = pl(S.bomb.holder); m.innerHTML = '<div class="card" id="panel" style="text-align:center"><div class="big" style="font-size:64px;margin-top:20px">' + esc(hh ? hh.name : "") + ' has the spud!</div>' + spudSVG(true, "width:260px;margin-top:20px") + "</div>"; return; }
    if (r === "final") { m.innerHTML = '<div class="card" id="panel" style="text-align:center"><div class="big" style="font-size:80px;margin-top:40px">Clocks are set!</div><div class="sub" style="margin-top:20px">Answer right to stop your clock. Run out and you\'re out.</div></div>'; return; }
    m.innerHTML = "";
  }
  function qLabel() { var r = rt(); if (r === "bomb") { return "Spud " + S.qn + " of " + S.qcount; } if (r === "final") { return "Question " + S.qn; } return "Q " + S.qn + " of " + S.qcount; }
  function spudSVG(lit, style) {
    return '<svg viewBox="0 0 200 180" style="' + (style || "width:100%") + '"><g class="' + (lit ? "spudwob" : "") + '"><path d="M30 110 C10 70 50 30 100 40 C150 30 196 70 176 116 C164 150 120 166 92 160 C56 158 40 140 30 110Z" fill="#c8964a" stroke="#1d1a2b" stroke-width="5"/>' +
      '<circle cx="70" cy="90" r="4" fill="#8a6430"/><circle cx="140" cy="120" r="5" fill="#8a6430"/><circle cx="110" cy="70" r="3" fill="#8a6430"/><ellipse cx="80" cy="104" rx="10" ry="12" fill="#fff" stroke="#1d1a2b" stroke-width="3"/><ellipse cx="118" cy="104" rx="10" ry="12" fill="#fff" stroke="#1d1a2b" stroke-width="3"/><circle cx="82" cy="107" r="5" fill="#1d1a2b"/><circle cx="116" cy="107" r="5" fill="#1d1a2b"/><ellipse cx="99" cy="134" rx="9" ry="7" fill="#5a1e1e" stroke="#1d1a2b" stroke-width="3"/>' +
      '<path d="M120 44 C128 20 150 14 160 8" stroke="#1d1a2b" stroke-width="6" fill="none"/>' + (lit ? '<circle cx="162" cy="8" r="10" fill="#ffd23f"><animate attributeName="r" values="6;12;6" dur=".3s" repeatCount="indefinite"/></circle><circle cx="162" cy="8" r="5" fill="#ff4b1f"/>' : "") + "</g></svg>";
  }
  function render() {
    if (!S) { return; }
    var r = rt();
    $("rinfo").textContent = S.ph === "lobby" ? S.players.length + " of 8 players · " + LEN[S.len].name + " game" : r && S.ph !== "over" ? "Round " + (S.ri + 1) + " · " + RNAME[r] : "";
    $("joinmini").classList.toggle("hidden", S.ph === "lobby");
    $("jcode").textContent = S.code;
    renderPods(); renderMain(false);
  }
  function confetti() {
    var c = $("conf"), cols = ["#ffd23f", "#ff4b6e", "#2f80ed", "#27ae60", "#ff8a1f", "#9b51e0"]; c.innerHTML = "";
    for (var i = 0; i < 140; i++) { var e = document.createElement("i"); e.style.left = Math.random() * 1600 + "px"; e.style.background = cols[i % cols.length]; e.style.animationDuration = 2.5 + Math.random() * 3 + "s"; e.style.animationDelay = Math.random() * 1.5 + "s"; c.appendChild(e); }
    setTimeout(function () { c.innerHTML = ""; }, 8000);
  }

  /* ---------- controls ---------- */
  function setCtl() { $("cVoice").textContent = "Voice: " + LNAME[OPT.voice]; $("cSound").textContent = "Sound: " + LNAME[OPT.sound]; setVol(); QS.store("opts", OPT); }
  $("cVoice").onclick = function () { OPT.voice = (OPT.voice + 1) % 4; if (!OPT.voice) { stopVoice(); } setCtl(); if (OPT.voice) { say("Can you hear me now? Grand."); } };
  $("cSound").onclick = function () { OPT.sound = (OPT.sound + 1) % 4; setCtl(); ac(); SFX.right(); };
  $("cFull").onclick = function () { var d = document.documentElement; if (d.requestFullscreen) { d.requestFullscreen(); } else if (d.webkitRequestFullscreen) { d.webkitRequestFullscreen(); } };
  $("cNew").onclick = function () { if (S && S.ph !== "lobby") { toLobby(); } };
  $("cGames").onclick = function () { stopVoice(); location.href = "../games/" + (/[?&]app=1/.test(location.search) || window.AndroidTTS ? "?app=1" : ""); };
  setCtl();
  function primary() {
    if (!$("start").classList.contains("hidden")) { openStudio(false); return; }
    if (!S) { return; }
    if (S.ph === "lobby") { startGame(); } else if (S.ph === "over") { playAgain(); } else { skip(); }
  }
  window.addEventListener("pagehide", function () { clearTimeout(talkT); stopVoice(); clearInterval(broadcastTimer); if (net && net.destroy) { net.destroy(); } });
  window.addEventListener("pageshow", function (event) { if (event.persisted && S) { openRoom(S.code); } });
  document.addEventListener("keydown", function (e) {
    var k = e.key || "";
    if (k === "Enter" || k === " " || e.keyCode === 13) { e.preventDefault(); primary(); return; }
    if (S && S.ph === "lobby" && (k === "ArrowLeft" || k === "ArrowRight")) { var ks = ["short", "std", "long"], i = ks.indexOf(S.len); i = (i + (k === "ArrowRight" ? 1 : 2)) % 3; S.len = ks[i]; mainKey = ""; sync(); }
  });
  function openStudio(res) {
    ac(); $("start").classList.add("hidden"); $("host").innerHTML = '<div class="hflip">' + QS.hostSVG() + '</div>'; QS.injectCSS();
  /* 3D Dessie where the device can handle it; ?flat=1 keeps the 2D one */
  if (window.Dessie2D && !/[?&]flat=1/.test(location.search)) { try { window.Dessie2D.mount($("host"), "host/"); } catch (e) { } }
  hostEnter();
    if (res && S) { resume(); } else { newRoom(); }
  }
  QS.injectCSS();
  var saved = QS.store("tv");
  if (saved && saved.code && saved.t && Date.now() - saved.t < 6 * 3600000 && saved.players && saved.players.length) { S = saved; $("resumeBtn").classList.remove("hidden"); $("resumeBtn").textContent = "Carry on the last game (" + saved.code + ")"; }
  $("startBtn").onclick = function (e) { e.stopPropagation(); S = null; openStudio(false); };
  $("resumeBtn").onclick = function (e) { e.stopPropagation(); openStudio(true); };
  $("start").onclick = function () { openStudio(false); };
  var origSave = save; save = function () { S.t = Date.now(); origSave(); };
  /* ---------- practice robots: add ?bots=2 to the TV address to get opponents for a solo test ---------- */
  var BOTN = Math.max(0, Math.min(6, +((/[?&]bots=(\d)/.exec(location.search) || [])[1] || 0))), BOTNAMES = ["Robo Rita", "Botty Barry", "Chip", "Sparky", "Gizmo Gina", "Tin Tom"], botDue = {};
  function isBot(id) { return String(id).indexOf("bot") === 0; }
  if (BOTN) {
    setInterval(function () {
      if (!S || !S.players) { return; }
      var bots = S.players.filter(function (p) { return isBot(p.id); }), humans = S.players.length - bots.length, now = Date.now(), i;
      for (i = 0; i < bots.length; i++) { bots[i].seen = now; }
      if (S.ph === "lobby" && humans >= 1 && bots.length < BOTN && S.players.length < 8 && !botDue.join) {
        botDue.join = now + 1200;
      }
      if (botDue.join && now > botDue.join) {
        botDue.join = 0; var free = QS.CH.filter(function (c) { return !takenCh(c.id, ""); });
        if (free.length && S.ph === "lobby") { var k = bots.length; onMsg({ k: "join", id: "bot" + k + "_" + S.code, name: BOTNAMES[k % BOTNAMES.length], ch: free[Math.floor(Math.random() * free.length)].id }); }
      }
      for (i = 0; i < bots.length; i++) {
        var b = bots[i], key = b.id;
        if (S.ph === "q" && S.q && !S.ans[b.id] && eligible(b.id) && !b.out) {
          var dk = key + ":" + S.q.seq;
          if (!botDue[dk]) { botDue[dk] = now + 1200 + Math.random() * S.q.dur * 0.6; }
          else if (botDue[dk] > 0 && now > botDue[dk]) { botDue[dk] = -1; var a = Math.random() < 0.55 ? S.q.right : Math.floor(Math.random() * 4); onMsg({ k: "ans", id: b.id, seq: S.q.seq, a: a, rt: now - S.q.t0 }); }
        }
        if (S.ph === "pick" && S.picker === b.id && S.picked == null) { if (!botDue.pick) { botDue.pick = now + 2500; } else if (now > botDue.pick) { botDue.pick = 0; onMsg({ k: "pick", id: b.id, i: Math.floor(Math.random() * 3) }); } }
        if (S.ph === "steal" && S.thief === b.id) { if (!botDue.rob) { botDue.rob = now + 2500; } else if (now > botDue.rob) { botDue.rob = 0; var vs = victims(b.id); if (vs.length) { onMsg({ k: "rob", id: b.id, v: vs[Math.floor(Math.random() * vs.length)].id }); } } }
      }
    }, 250);
  }

  window.QSTV = { state: function () { return S; }, pub: pub, primary: primary, clipsFor: clipsFor };
})();

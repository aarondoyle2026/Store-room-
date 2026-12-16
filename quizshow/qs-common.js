/* Hit the Buzzer! shared code: characters, host, colours, realtime. ES5 only. */
var QS = (function () {
  var D = "#1d1a2b";
  var PCOL = ["#2f80ed", "#ff8a1f", "#27ae60", "#f2c230", "#e63974", "#9b51e0", "#18c6c6", "#ef4040"];
  var PNAME = ["Blue", "Orange", "Green", "Yellow", "Pink", "Purple", "Teal", "Red"];
  var ACOL = ["#2f80ed", "#ff8a1f", "#27ae60", "#f2c230"];
  var ANAME = ["Blue", "Orange", "Green", "Yellow"];

  var CAP = "M23 46 C22 26 36 17 50 17 C64 17 78 26 77 46 C70 34 60 30 50 30 C40 30 30 34 23 46Z";
  function ears(skin) { return '<circle cx="23" cy="51" r="6" fill="' + skin + '" stroke="' + D + '" stroke-width="2"/><circle cx="77" cy="51" r="6" fill="' + skin + '" stroke="' + D + '" stroke-width="2"/>'; }
  var STACHE = '<path d="M35 61 C41 54 47 55 50 58 C53 55 59 54 65 61 C59 63 53 62 50 60 C47 62 41 63 35 61Z" fill="#3b2416"/>';

  /* the eight illustrated contestants (chars/cN_b = head and shoulders, cN_f = full body) */
  var CH = [
    { id: "c1", name: "Róisín", sound: "sparkle" },
    { id: "c2", name: "Gloria", sound: "disco" },
    { id: "c3", name: "Saoirse", sound: "whistle" },
    { id: "c4", name: "Nana Nuala", sound: "honk" },
    { id: "c5", name: "Dara", sound: "horn" },
    { id: "c6", name: "Kenji", sound: "laser" },
    { id: "c7", name: "Uncle Mick", sound: "moo" },
    { id: "c8", name: "Tash Tommy", sound: "boing" }
  ];
  var BYID = {};
  for (var i = 0; i < CH.length; i++) { BYID[CH[i].id] = CH[i]; }

  var CHPATH = (typeof window !== "undefined" && window.QS_CHPATH) || "chars/";
  function charSVG(id, col, extraClass, full) {
    var c = BYID[id] || CH[0];
    return '<div class="ch chimg' + (full ? " full" : "") + (extraClass ? " " + extraClass : "") + '" data-c="' + c.id + '"><img src="' + CHPATH + c.id + (full ? "_f" : "_b") + '.webp" alt="" draggable="false"></div>';
  }
  function charFull(id, extraClass) { return charSVG(id, null, extraClass, true); }

  var CSS = [
    ".ch{display:block;width:100%;height:auto;overflow:visible}",
    ".chimg{position:relative;width:100%;height:100%}.chimg img{position:absolute;left:0;top:0;width:100%;height:100%;object-fit:contain;object-position:50% 100%;transform-origin:50% 100%;-webkit-user-drag:none;user-select:none}",
    ".chimg img{animation:qsBreathe 3.2s ease-in-out infinite}@keyframes qsBreathe{50%{transform:translateY(-2px) scaleY(1.012)}}",
    ".chimg.happy img{animation:qsHop .45s ease-in-out 4}@keyframes qsHop{50%{transform:translateY(-16px) scale(1.04)}}",
    ".chimg.sad img{animation:qsSadI .4s ease-in-out 3;filter:saturate(.7)}@keyframes qsSadI{25%{transform:translateX(-5px) rotate(-4deg)}75%{transform:translateX(5px) rotate(4deg)}}",
    ".chimg.buzz img{animation:qsPopI .3s ease-out 1}@keyframes qsPopI{40%{transform:scale(1.12) translateY(-6px)}}",
    ".chimg.out img{filter:grayscale(1) brightness(.6);animation:none;transform:rotate(-6deg) translateY(6px)}",
    ".ch .mo,.ch .md{display:none}.ch.buzz .ms,.ch.sad .ms,.ch.out .ms{display:none}.ch.buzz .mo{display:inline}.ch.sad .md,.ch.out .md{display:inline}",
    ".ch .eyes{transform-box:fill-box;transform-origin:center;animation:qsBlink 5s infinite}",
    "@keyframes qsBlink{0%,94%,100%{transform:scaleY(1)}97%{transform:scaleY(.1)}}",
    ".ch .bob{transform-box:fill-box;transform-origin:50% 100%;animation:qsBob 2.6s ease-in-out infinite}",
    "@keyframes qsBob{50%{transform:translateY(-2px) rotate(1.5deg)}}",
    ".ch.happy .bob{animation:qsJump .45s ease-in-out 4}@keyframes qsJump{50%{transform:translateY(-14px) scale(1.05)}}",
    ".ch.sad .bob{animation:qsShake .35s ease-in-out 3}@keyframes qsShake{25%{transform:translateX(-4px) rotate(-4deg)}75%{transform:translateX(4px) rotate(4deg)}}",
    ".ch.buzz .bob{animation:qsPop .3s ease-out 1}@keyframes qsPop{40%{transform:scale(1.12) translateY(-4px)}}",
    ".ch .brows,.ch .bl,.ch .br{transform-box:fill-box;transform-origin:center;transition:transform .25s}",
    ".ch.buzz .brows,.ch.happy .brows{transform:translateY(-4px)}.ch.sad .bl{transform:rotate(-18deg) translateY(2px)}.ch.sad .br{transform:rotate(18deg) translateY(2px)}",
    ".ch.out{filter:grayscale(1) brightness(.55)}.ch.out .bob{animation:none;transform:rotate(-8deg) translateY(6px)}",
    ".ch .blinky{animation:qsBl 1s steps(2) infinite}@keyframes qsBl{50%{opacity:.2}}",
    ".host .mtalk{display:none}.host.talk .mgrin{display:none}.host.talk .mtalk{display:inline}",
    ".host .mtalk{transform-box:fill-box;transform-origin:50% 0;animation:qsYap .14s ease-in-out infinite alternate}@keyframes qsYap{from{transform:scaleY(.25)}to{transform:scaleY(1)}}",
    ".host .heyes{transform-box:fill-box;transform-origin:center;animation:qsBlink 4.3s infinite}.host .shut{display:none}",
    ".host.laugh .heyes{display:none}.host.laugh .shut{display:inline}",
    ".host .hbl,.host .hbr{transform-box:fill-box;transform-origin:center;transition:transform .25s}",
    ".host.smug .hbr{transform:translateY(-9px) rotate(-12deg)}.host.shock .hbl,.host.shock .hbr{transform:translateY(-11px)}.host.sad .hbl{transform:rotate(-16deg)}.host.sad .hbr{transform:rotate(16deg)}",
    /* full-body rig: all pivots in viewBox units */
    ".host .hb,.host .hd,.host .ll,.host .lr,.host .al,.host .ar,.host .fl,.host .fr{transform-box:view-box}",
    ".host .hb{transform-origin:110px 440px;animation:qsSway 3.2s ease-in-out infinite}@keyframes qsSway{0%,100%{transform:rotate(-1deg)}50%{transform:rotate(1deg) translateY(-2px)}}",
    ".host .hd{transform-origin:110px 196px;transition:transform .3s}",
    ".host .ll{transform-origin:96px 318px}.host .lr{transform-origin:124px 318px}.host .fl{transform-origin:94px 372px}.host .fr{transform-origin:126px 372px}",
    ".host .al{transform-origin:64px 222px;transition:transform .35s ease}.host .ar{transform-origin:156px 222px;transition:transform .35s ease}",
    ".host.talk .ar{animation:qsMic 1.1s ease-in-out infinite}@keyframes qsMic{50%{transform:rotate(-5deg)}}",
    ".host.talk .al{animation:qsHand 1.6s ease-in-out infinite}@keyframes qsHand{30%{transform:rotate(-28deg)}60%{transform:rotate(-10deg)}}",
    ".host.laugh .hb{animation:qsLol .22s ease-in-out 8}@keyframes qsLol{50%{transform:translateY(-7px) rotate(2deg)}}",
    /* walking */
    ".host.walk .hb{animation:qsStep .26s ease-in-out infinite alternate}@keyframes qsStep{from{transform:translateY(0) rotate(-2deg)}to{transform:translateY(-9px) rotate(2deg)}}",
    ".host.walk .ll{animation:qsLegA .52s ease-in-out infinite}.host.walk .lr{animation:qsLegB .52s ease-in-out infinite}",
    "@keyframes qsLegA{0%,100%{transform:rotate(24deg)}50%{transform:rotate(-24deg)}}@keyframes qsLegB{0%,100%{transform:rotate(-24deg)}50%{transform:rotate(24deg)}}",
    ".host.walk .fl{animation:qsKnA .52s ease-in-out infinite}.host.walk .fr{animation:qsKnB .52s ease-in-out infinite}",
    "@keyframes qsKnA{0%,100%{transform:rotate(0)}50%{transform:rotate(-30deg)}}@keyframes qsKnB{0%,100%{transform:rotate(-30deg)}50%{transform:rotate(0)}}",
    ".host.walk .al{animation:qsSwing .52s ease-in-out infinite}@keyframes qsSwing{0%,100%{transform:rotate(-26deg)}50%{transform:rotate(26deg)}}",
    ".host.walk .ar{animation:none;transform:rotate(-4deg)}",
    /* gestures */
    ".host.wave .al{animation:qsWave .5s ease-in-out infinite alternate}@keyframes qsWave{from{transform:rotate(140deg)}to{transform:rotate(170deg)}}",
    ".host.point .al{animation:none;transform:rotate(62deg)}.host.point .hd{transform:rotate(-6deg)}",
    ".host.pointup .al{animation:none;transform:rotate(120deg)}",
    ".host.watch .al{animation:none;transform:rotate(-22deg)}.host.watch .hd{transform:rotate(7deg)}.host.watch .fr{animation:qsTap .3s ease-in-out infinite alternate}@keyframes qsTap{to{transform:rotate(-14deg)}}",
    ".host.quiff .al{animation:none;transform:rotate(168deg)}.host.quiff .hd{transform:rotate(-5deg)}",
    ".host.shrug .al{animation:none;transform:rotate(55deg)}.host.shrug .ar{animation:none;transform:rotate(-25deg)}.host.shrug .hd{animation:qsShrug .6s ease-in-out 2}@keyframes qsShrug{50%{transform:translateY(6px)}}",
    ".host.jump .hb{animation:qsJumpH .5s ease-out 2}@keyframes qsJumpH{40%{transform:translateY(-46px)}}.host.jump .al{transform:rotate(150deg)}",
    ".host.duck .hb{animation:qsDuck 1.4s ease-in-out 1}@keyframes qsDuck{20%,70%{transform:translateY(60px) scaleY(.8)}}.host.duck .al{transform:rotate(-150deg)}",
    ".host.bow .hb{animation:qsBow 1.6s ease-in-out 1}@keyframes qsBow{30%,70%{transform:rotate(-14deg) translateY(10px)}}.host.bow .al{transform:rotate(-60deg)}",
    ".host.dance .hb{animation:qsDance .4s ease-in-out infinite alternate}@keyframes qsDance{from{transform:rotate(-7deg) translateY(0)}to{transform:rotate(7deg) translateY(-14px)}}",
    ".host.dance .ll{animation:qsLegA .8s ease-in-out infinite}.host.dance .lr{animation:qsLegB .8s ease-in-out infinite}",
    ".host.dance .al{animation:qsDA .4s ease-in-out infinite alternate}@keyframes qsDA{from{transform:rotate(120deg)}to{transform:rotate(165deg)}}",
    ".host.dance .ar{animation:qsDB .4s ease-in-out infinite alternate}@keyframes qsDB{from{transform:rotate(-10deg)}to{transform:rotate(-40deg)}}",
    ".host.spin{animation:qsSpin .9s ease-in-out 1}@keyframes qsSpin{50%{transform:scaleX(-1)}}",
    ".host .spark{animation:qsSpark 1.6s ease-in-out infinite}@keyframes qsSpark{50%{opacity:.15}}"
  ].join("\n");

  function hostSVG() {
    var sk = "#f2c19b", hair = "#b5562a", jk = "#1f8a5b", tr = "#2b2350", sh = "#1a1426";
    function limb(d, w, c) { return '<path d="' + d + '" stroke="' + D + '" stroke-width="' + (w + 6) + '" fill="none" stroke-linecap="round" stroke-linejoin="round"/><path d="' + d + '" stroke="' + c + '" stroke-width="' + w + '" fill="none" stroke-linecap="round" stroke-linejoin="round"/>'; }
    function leg(x, cls, fcls, dir) {
      return '<g class="' + cls + '">' + limb("M" + x + " 318 L" + x + " 372", 24, tr) + '<g class="' + fcls + '">' + limb("M" + x + " 372 L" + x + " 414", 22, tr) +
        '<path d="M' + (x - 16) + ' 412 Q' + (x - 16) + ' 428 ' + (x + 4 + dir * 12) + ' 430 Q' + (x + 22 * dir + (dir < 0 ? 0 : 6)) + ' 430 ' + (x + 20 * dir) + ' 418 Q' + x + ' 404 ' + (x - 16) + ' 412Z" fill="' + sh + '" stroke="' + D + '" stroke-width="3"/><path d="M' + (x - 10) + ' 414 q8 -4 16 0" stroke="#fff" stroke-width="2" opacity=".5" fill="none"/></g></g>';
    }
    var h = '<svg class="host" viewBox="0 0 220 440"><ellipse cx="110" cy="432" rx="62" ry="7" fill="rgba(0,0,0,.35)"/><g class="hb">';
    h += leg(96, "ll", "fl", -1) + leg(124, "lr", "fr", 1);
    /* free arm (behind body edge) */
    h += '<g class="al">' + limb("M64 222 Q50 262 54 300", 20, jk) + '<circle cx="54" cy="306" r="12" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/><path d="M48 300 l-4 -6 M54 298 l0 -7 M60 300 l4 -6" stroke="' + D + '" stroke-width="2" stroke-linecap="round"/></g>';
    /* torso */
    h += '<path d="M58 326 C52 270 60 214 110 204 C160 214 168 270 162 326 Q110 336 58 326Z" fill="' + jk + '" stroke="' + D + '" stroke-width="3"/>';
    var sp = "", pts = [[70, 236], [80, 262], [68, 290], [150, 240], [140, 266], [152, 296], [76, 314], [144, 316], [86, 288], [134, 286], [64, 262], [156, 268]];
    for (var i = 0; i < pts.length; i++) { sp += '<circle class="spark" style="animation-delay:' + (i * 0.17).toFixed(2) + 's" cx="' + pts[i][0] + '" cy="' + pts[i][1] + '" r="3" fill="#fff6a8"/>'; }
    h += sp;
    h += '<path d="M94 206 L110 300 L126 206Z" fill="#fff" stroke="' + D + '" stroke-width="2.5"/>';
    h += '<path d="M80 210 L106 300 L92 208Z M140 210 L114 300 L128 208Z" fill="#ff4fa3" stroke="' + D + '" stroke-width="2.5"/>';
    h += '<circle cx="110" cy="246" r="3" fill="' + D + '"/><circle cx="110" cy="266" r="3" fill="' + D + '"/>';
    h += '<path d="M96 210 L110 218 L96 226Z M124 210 L110 218 L124 226Z" fill="#ff4fa3" stroke="' + D + '" stroke-width="2.5"/><circle cx="110" cy="218" r="4.5" fill="#ffd23f" stroke="' + D + '" stroke-width="2"/>';
    h += '<rect x="64" y="312" width="92" height="12" rx="4" fill="' + sh + '" stroke="' + D + '" stroke-width="2.5"/><rect x="102" y="311" width="16" height="14" rx="3" fill="#ffd23f" stroke="' + D + '" stroke-width="2"/>';
    /* head */
    h += '<g class="hd"><rect x="96" y="172" width="28" height="36" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/>';
    h += '<ellipse cx="58" cy="112" rx="10" ry="14" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/><ellipse cx="162" cy="112" rx="10" ry="14" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/>';
    h += '<ellipse cx="110" cy="112" rx="50" ry="62" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/>';
    h += '<path d="M60 96 C60 120 64 132 68 140 L72 104Z M160 96 C160 120 156 132 152 140 L148 104Z" fill="' + hair + '" stroke="' + D + '" stroke-width="2.5"/>';
    h += '<path d="M58 100 C46 52 70 14 118 12 C160 10 186 36 170 70 C168 56 154 46 136 48 C152 34 118 22 96 38 C80 50 70 64 64 100Z" fill="' + hair + '" stroke="' + D + '" stroke-width="3"/>';
    h += '<path d="M86 30 C104 18 140 18 156 34" stroke="#e07b45" stroke-width="5" fill="none" stroke-linecap="round"/>';
    h += '<circle cx="80" cy="140" r="9" fill="#ff7a8a" opacity=".35"/><circle cx="140" cy="140" r="9" fill="#ff7a8a" opacity=".35"/>';
    h += '<g class="heyes"><ellipse cx="90" cy="106" rx="11" ry="12" fill="#fff" stroke="' + D + '" stroke-width="2.5"/><ellipse cx="130" cy="106" rx="11" ry="12" fill="#fff" stroke="' + D + '" stroke-width="2.5"/><circle cx="93" cy="108" r="5.5" fill="#2a6f97"/><circle cx="133" cy="108" r="5.5" fill="#2a6f97"/><circle cx="93" cy="108" r="2.6" fill="' + D + '"/><circle cx="133" cy="108" r="2.6" fill="' + D + '"/><circle cx="95" cy="105" r="1.6" fill="#fff"/><circle cx="135" cy="105" r="1.6" fill="#fff"/></g>';
    h += '<g class="shut"><path d="M79 108 Q90 98 101 108" stroke="' + D + '" stroke-width="3.5" fill="none" stroke-linecap="round"/><path d="M119 108 Q130 98 141 108" stroke="' + D + '" stroke-width="3.5" fill="none" stroke-linecap="round"/></g>';
    h += '<path class="hbl" d="M76 88 Q90 78 102 86" stroke="#8a3b18" stroke-width="7" fill="none" stroke-linecap="round"/><path class="hbr" d="M118 86 Q130 78 144 88" stroke="#8a3b18" stroke-width="7" fill="none" stroke-linecap="round"/>';
    h += '<path d="M110 112 C104 126 102 132 110 134 C114 134 116 132 115 130" fill="none" stroke="' + D + '" stroke-width="3" stroke-linecap="round"/>';
    h += '<g class="mgrin"><path d="M82 144 Q110 176 138 144 Q110 156 82 144Z" fill="#5a1e1e" stroke="' + D + '" stroke-width="3" stroke-linejoin="round"/><path d="M88 147 Q110 156 132 147 L130 152 Q110 159 90 152Z" fill="#fff"/></g>';
    h += '<g class="mtalk"><ellipse cx="110" cy="152" rx="17" ry="14" fill="#5a1e1e" stroke="' + D + '" stroke-width="3"/><path d="M96 146 Q110 140 124 146 L122 150 Q110 146 98 150Z" fill="#fff"/><ellipse cx="110" cy="160" rx="9" ry="4" fill="#e0607e"/></g></g>';
    /* mic arm (in front) */
    h += '<g class="ar">' + limb("M156 222 Q186 262 178 226", 20, jk) + '<circle cx="176" cy="218" r="12" fill="' + sk + '" stroke="' + D + '" stroke-width="3"/><rect x="171" y="172" width="10" height="42" rx="4" fill="#333" stroke="' + D + '" stroke-width="2"/><circle cx="176" cy="168" r="12" fill="#9aa5b1" stroke="' + D + '" stroke-width="3"/><path d="M168 164h16M167 169h18M169 174h14" stroke="#6c7683" stroke-width="1.5"/></g>';
    h += '</g></svg>';
    return h;
  }

  function injectCSS() {
    if (document.getElementById("qsCSS")) { return; }
    var st = document.createElement("style"); st.id = "qsCSS"; st.textContent = CSS; document.head.appendChild(st);
  }

  /* ---------- realtime via Supabase broadcast ---------- */
  var sbLoading = null;
  var netScript = document.currentScript;
  var sbScriptURL = (netScript && netScript.src ? netScript.src.replace(/[^/]*$/, "") : "") + "../games/dessie/vendor/supabase-2.45.4.min.js";
  function loadSB(cb) {
    if (window.supabase && window.supabase.createClient) { cb(); return; }
    if (sbLoading) { sbLoading.push(cb); return; }
    sbLoading = [cb];
    var s = document.createElement("script"), finished = false;
    var timer = setTimeout(function () { finish("load_timeout"); }, 10000);
    function finish(err) {
      if (finished) { return; } finished = true; clearTimeout(timer);
      var callbacks = sbLoading; sbLoading = null;
      if (err && s.parentNode) { s.parentNode.removeChild(s); }
      callbacks.forEach(function (ready) { ready(err); });
    }
    s.src = sbScriptURL;
    s.onload = function () { finish(window.supabase && window.supabase.createClient ? null : "load"); };
    s.onerror = function () { finish("load"); };
    document.head.appendChild(s);
  }
  function Net(code, onMsg, onStatus) {
    var self = this;
    self.ch = null; self.cl = null; self.ok = false; self.q = []; self.dead = false; self.generation = 0;
    function notify(st, reason) { if (!self.dead && onStatus) { onStatus(st, reason); } }
    function release() {
      clearTimeout(self.readyTimer); self.readyTimer = null; self.ok = false;
      if (self.bc) { self.bc.close(); self.bc = null; }
      if (self.cl) {
        try { var removal = self.cl.removeAllChannels(); if (removal && removal.catch) { removal.catch(function () {}); } } catch (e) {}
        try { self.cl.realtime.disconnect(); } catch (e) {}
        try { self.cl.auth.stopAutoRefresh(); } catch (e) {}
      }
      self.ch = null; self.cl = null;
    }
    self.onSendFailure = function () { notify("error", "send"); };
    self.destroy = function () {
      if (self.dead) { return; } self.dead = true; self.generation++; release(); self.q = [];
      if (window.removeEventListener) { window.removeEventListener("online", online); }
    };
    self.retry = function () {
      if (self.dead) { return; }
      var generation = ++self.generation; release();
      function current() { return !self.dead && generation === self.generation; }
      function failed(reason) { if (current()) { self.ok = false; clearTimeout(self.readyTimer); notify("error", reason); } }
      /* local mode only connects tabs on this device; shared laptops use the internet service. */
      if (/[?&]local=1/.test(location.search) && window.BroadcastChannel) {
        self.bc = new BroadcastChannel("qs_" + code); self.local = true;
        self.bc.onmessage = function (e) { if (current()) { onMsg(e.data); } };
        self.readyTimer = setTimeout(function () { if (current()) { self.ok = true; flush(); notify("SUBSCRIBED"); } }, 0);
        return;
      }
      self.local = false;
      self.readyTimer = setTimeout(function () { failed("connection_timeout"); }, 12000);
      loadSB(function (err) {
        if (!current()) { return; }
        if (err || !window.HB_ONLINE || !window.HB_ONLINE.url || !window.HB_ONLINE.key) { failed(err || "configuration"); return; }
        try {
          self.cl = window.supabase.createClient(window.HB_ONLINE.url, window.HB_ONLINE.key, { auth: { persistSession: false, autoRefreshToken: false }, realtime: { params: { eventsPerSecond: 40 } } });
          self.ch = self.cl.channel("qs_" + code, { config: { broadcast: { self: false } } });
          self.ch.on("broadcast", { event: "m" }, function (p) { if (current()) { onMsg(p.payload); } });
          self.ch.subscribe(function (st) {
            if (!current()) { return; }
            if (st === "SUBSCRIBED") { clearTimeout(self.readyTimer); self.ok = true; flush(); notify(st); }
            else if (st === "CHANNEL_ERROR" || st === "TIMED_OUT" || st === "CLOSED") { failed(st); }
            else { notify(st); }
          });
        } catch (e) { failed("connection"); }
      });
    };
    function flush() {
      var pending = self.q; self.q = [];
      pending.forEach(function (item) { if (Date.now() - item.at < 10000) { self.send(item.message); } });
    }
    function online() { if (!self.dead && !self.ok) { self.retry(); } }
    if (window.addEventListener) { window.addEventListener("online", online); }
    self.retry();
  }
  Net.prototype.send = function (obj) {
    var self = this;
    if (self.dead) { return; }
    if (!self.ok) {
      /* Replace stale heartbeats and snapshots instead of collecting them during an outage. */
      self.q = self.q.filter(function (item) { return !(item.message.k === obj.k && item.message.id === obj.id && /^(hi|st|join)$/.test(obj.k)); });
      self.q.push({ message: obj, at: Date.now() }); if (self.q.length > 50) { self.q.shift(); } return;
    }
    if (self.local) { try { self.bc.postMessage(obj); } catch (e) {} return; }
    var channel = self.ch, generation = self.generation;
    function failed() { if (!self.dead && generation === self.generation) { self.ok = false; if (self.onSendFailure) { self.onSendFailure(); } } }
    try { var result = channel.send({ type: "broadcast", event: "m", payload: obj }); if (result && result.then) { result.then(function (status) { if (status === "error" || status === "timed out") { failed(); } }, failed); } } catch (e) { failed(); }
  };

  function esc(s) { return String(s == null ? "" : s).replace(/[&<>"']/g, function (c) { return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]; }); }
  function uid() { return "p" + Math.random().toString(36).slice(2, 10); }
  function store(k, v) { try { if (v === undefined) { var r = localStorage.getItem("qs_" + k); return r == null ? null : JSON.parse(r); } localStorage.setItem("qs_" + k, JSON.stringify(v)); } catch (e) { return null; } }

  return { CH: CH, BYID: BYID, PCOL: PCOL, PNAME: PNAME, ACOL: ACOL, ANAME: ANAME, charSVG: charSVG, charFull: charFull, hostSVG: hostSVG, injectCSS: injectCSS, Net: Net, esc: esc, uid: uid, store: store };
})();

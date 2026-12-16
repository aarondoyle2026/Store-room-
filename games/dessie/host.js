/* Shared, public-only Seanie narration. Game clocks and private game data stay in their games. */
(function () {
  "use strict";
  var script = document.currentScript;
  var base = new URL("../../", script && script.src || location.href);
  var game = script && script.getAttribute("data-dessie-game") || "hub";
  var params = new URLSearchParams(location.search);
  var app = params.get("app") === "1" || !!window.AndroidTTS;
  var enabled = params.get("quiet") !== "1", speaker = true, timed = false, unlocked = false;
  try { if (params.get("quiet") !== "1" && localStorage.getItem("dessie_voice") === "off") { enabled = false; } } catch (e) {}
  var panel, caption, voiceButton, figure, pose, lines = {}, manifest = {}, voiceMatchers = [], ready = false;
  var queue = [], seen = {}, seenOrder = [], current = null, last = null, serial = 0, audio = null, timer = null, androidDone = null, preloadAbort = null;
  var awaiting = [], actorBoxes = [], motionKey = "", motion = { type: "idle", key: "" }, speaking = false;

  function eachActor(method, value) {
    actorBoxes.forEach(function (box) {
      var actor = box.dessieActor;
      if (actor && typeof actor[method] === "function") { actor[method](value); }
    });
  }
  function speechMotion(on, element) {
    speaking = !!on;
    if (pose) { if (speaking) { pose.classList.add("talk"); } else { pose.classList.remove("talk"); } }
    actorBoxes.forEach(function (box) { box.setAttribute("data-dessie-speaking", String(speaking)); });
    eachActor("setAudio", speaking ? element || null : null);
    eachActor("setTalking", speaking);
  }
  function syncMotion() {
    actorBoxes.forEach(function (box) {
      box.setAttribute("data-dessie-timed", String(timed));
      if (box !== figure) { box.hidden = timed && !(box.getAttribute && box.getAttribute("data-dessie-timed-visible") === "true"); }
    });
    if (timed || !speaker) { eachActor("setCue", "quiet"); eachActor("pause"); }
    else { eachActor("resume"); }
  }
  function cueMotion(type, key) {
    if (!speaker || timed || !type || key && key === motionKey) { return; }
    motionKey = key || ""; motion = { type: type, key: key };
    eachActor("setCue", type);
  }
  function mountActors() {
    if (!window.Dessie2D) { return; }
    var boxes = [figure], nodes = document.querySelectorAll ? document.querySelectorAll("[data-dessie-actor]") : [];
    for (var i = 0; i < nodes.length; i++) { if (boxes.indexOf(nodes[i]) < 0) { boxes.push(nodes[i]); } }
    actorBoxes = boxes.filter(function (box) { return !!box; });
    if (nodes.length && panel) { panel.classList.add("dh-external"); }
    actorBoxes.forEach(function (box) {
      window.Dessie2D.mount(box, url("quizshow/host/"));
      if (box.dessieActor) { box.dessieActor.setTalking(speaking); if (speaking) { box.dessieActor.setAudio(audio); } if (!timed && speaker && motion.type !== "idle") { box.dessieActor.setCue(motion.type); } }
    });
    syncMotion();
  }

  function url(path) { return new URL(path, base).href; }
  function quiet() { return !enabled || !speaker; }
  function stop() {
    serial++; clearTimeout(timer); timer = null; androidDone = null;
    if (preloadAbort) { preloadAbort.abort(); preloadAbort = null; }
    if (audio) { audio.onended = audio.onerror = audio.onplaying = audio.onpause = audio.onwaiting = null; audio.pause(); audio.removeAttribute("src"); audio.load(); audio = null; }
    if (window.speechSynthesis) { window.speechSynthesis.cancel(); }
    if (window.AndroidTTS) { try { window.AndroidTTS.stop(); } catch (e) {} }
    speechMotion(false);
    current = null;
  }
  function paint() {
    if (!panel) { return; }
    panel.hidden = timed;
    voiceButton.textContent = !enabled ? "Voice off" : !unlocked ? "Enable voice" : "Voice on";
    voiceButton.setAttribute("aria-pressed", enabled && unlocked ? "true" : "false");
    voiceButton.disabled = !speaker;
    voiceButton.title = !speaker ? "Seanie speaks on the room host's screen" : "Turn Seanie's voice on or off";
    if (!speaker) { caption.textContent = "Seanie speaks on the room host's screen."; }
    else if (last && !current) { caption.textContent = last.text; }
    else if (!last) { caption.textContent = params.get("quiet") === "1" ? "Seanie is on the TV. Voice is off on this phone." : "Your host, Seanie. Ready when you are."; }
  }
  function complete(id) {
    if (id !== serial) { return; }
    clearTimeout(timer); timer = null; androidDone = null;
    speechMotion(false);
    if (audio) { audio.onended = audio.onerror = audio.onplaying = audio.onpause = audio.onwaiting = null; audio = null; }
    current = null;
    drain();
  }
  function fallback(text, id) {
    if (id !== serial || quiet() || timed) { return; }
    var duration = Math.max(1800, Math.min(28000, text.length * 72 + 1200));
    if (window.AndroidTTS) {
      try {
        if (window.AndroidTTS.ready()) {
          var started = Date.now();
          androidDone = function () { if (Date.now() - started > 250) { complete(id); } };
          window.AndroidTTS.speak(text, 1.03, 1, 1);
          speechMotion(true);
          timer = setTimeout(function () { complete(id); }, duration + 3000);
          return;
        }
      } catch (e) {}
    }
    if (window.speechSynthesis && window.SpeechSynthesisUtterance) {
      var utterance = new SpeechSynthesisUtterance(text);
      utterance.lang = "en-GB"; utterance.rate = 1.03;
      utterance.onstart = function () { if (id === serial && !quiet() && !timed) { speechMotion(true); } };
      utterance.onend = utterance.onerror = function () { complete(id); };
      timer = setTimeout(function () { complete(id); }, duration + 3000);
      try { window.speechSynthesis.speak(utterance); return; } catch (e) {}
    }
    // Captions remain useful on devices without speech support.
    timer = setTimeout(function () { complete(id); }, Math.min(duration, 6000));
  }
  function validClip(file) { return typeof file === "string" && /^[a-f0-9]{16}\.mp3$/.test(file); }
  function loadMatchers() {
    voiceMatchers = [];
    Object.keys(manifest.clips || {}).sort(function (a, b) { return b.length - a.length; }).forEach(function (text) {
      var file = manifest.clips[text];
      if (!validClip(file)) { return; }
      var escaped = text.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
      voiceMatchers.push({ re: new RegExp("^" + escaped.replace(/\\\{[nvsc]\\\}/g, ".{1,100}?") + "\\s*"), file: file });
    });
  }
  // Public captions keep names; their recordings use the name-free template. A caption
  // may join several catalog lines, so consume the complete caption before using audio.
  function clipsFor(text) {
    var clips = manifest.clips || {};
    if (Object.prototype.hasOwnProperty.call(clips, text) && validClip(clips[text])) { return [clips[text]]; }
    var rest = text, out = [], guard = 0, i, match;
    while (rest && guard++ < 4) {
      for (i = 0, match = null; i < voiceMatchers.length; i++) {
        match = voiceMatchers[i].re.exec(rest);
        if (match) { out.push(voiceMatchers[i].file); rest = rest.slice(match[0].length); break; }
      }
      if (!match) { return null; }
    }
    return rest || !out.length ? null : out;
  }
  function releaseClip(clip) {
    if (!clip) { return; }
    clip.onended = clip.onerror = clip.onplaying = clip.onpause = clip.onwaiting = null;
    clip.pause();
    if (audio === clip) { audio = null; }
  }
  function play(entry) {
    var id = ++serial, files = clipsFor(entry.text), index = 0, failed = false;
    current = entry; caption.textContent = entry.text;
    speechMotion(false);
    if (!files || !window.Audio) { fallback(entry.text, id); return; }
    function fail() {
      if (failed || id !== serial) { return; } failed = true;
      if (preloadAbort) { preloadAbort.abort(); preloadAbort = null; }
      clearTimeout(timer); timer = null; releaseClip(audio); speechMotion(false);
      // One full device utterance retains any instructions from an unavailable sequence.
      fallback(entry.text, id);
    }
    function next() {
      if (failed || id !== serial || quiet() || timed) { return; }
      if (!index && entry.expiresAt && Date.now() >= entry.expiresAt) { complete(id); return; }
      if (index >= files.length) { complete(id); return; }
      var file = files[index++], clip = new Audio(url("quizshow/voice/" + file));
      audio = clip; clip.preload = "auto";
      clip.onplaying = function () { if (id === serial && audio === clip && !failed && !quiet() && !timed) { speechMotion(true, clip); } };
      clip.onpause = clip.onwaiting = function () { if (id === serial && audio === clip) { speechMotion(false); } };
      clip.onended = function () {
        if (id !== serial || audio !== clip || failed) { return; }
        clearTimeout(timer); timer = null; releaseClip(clip); speechMotion(false);
        if (index < files.length) { timer = setTimeout(next, 180); } else { complete(id); }
      };
      clip.onerror = function () { if (audio === clip) { fail(); } };
      var duration = manifest.durations && manifest.durations[file];
      timer = setTimeout(fail, Math.max(8000, Math.min(45000, (typeof duration === "number" ? duration * 1000 : entry.text.length * 72) + 6000)));
      try { var promise = clip.play(); if (promise && promise.catch) { promise.catch(fail); } } catch (e) { fail(); }
    }
    if (files.length === 1) { next(); return; }
    // Verify every joined file before the first starts. Fetch also warms the browser
    // cache, and the same cancellation token fences requests that finish after a skip.
    timer = setTimeout(fail, 8000);
    preloadAbort = window.AbortController ? new window.AbortController() : null;
    Promise.all(files.map(function (file) {
      var options = { cache: "force-cache" }; if (preloadAbort) { options.signal = preloadAbort.signal; }
      return fetch(url("quizshow/voice/" + file), options).then(function (response) {
        if (!response.ok) { throw new Error("Unavailable voice clip"); }
        return response.arrayBuffer();
      }).then(function (bytes) { if (!bytes || !bytes.byteLength) { throw new Error("Empty voice clip"); } });
    })).then(function () {
      if (failed || id !== serial) { return; }
      clearTimeout(timer); timer = null; preloadAbort = null; next();
    }, fail);
  }
  function drain() {
    if (!ready || !panel || !unlocked || quiet() || timed || current || !queue.length) { return; }
    while (queue.length && (queue[0].silent || queue[0].expiresAt && Date.now() >= queue[0].expiresAt)) { queue.shift(); }
    if (!queue.length) { return; }
    play(queue.shift());
  }
  function remember(key) {
    if (!key) { return true; }
    if (seen[key]) { return false; }
    seen[key] = true; seenOrder.push(key);
    if (seenOrder.length > 200) { delete seen[seenOrder.shift()]; }
    return true;
  }
  function request(text, options) {
    options = options || {};
    if (typeof text !== "string" || !text || timed || !speaker || !remember(options.key)) { return; }
    last = { text: text, key: options.key, type: options.type, silent: options.silent === true, expiresAt: typeof options.expiresAt === "number" && isFinite(options.expiresAt) ? options.expiresAt : 0 }; paint();
    if (!enabled || last.silent || last.expiresAt && Date.now() >= last.expiresAt) { return; }
    queue.push(last); if (queue.length > 3) { queue.shift(); }
    drain();
  }
  function event(value) {
    value = value || {};
    if (value.game && lines[value.game]) { game = value.game; }
    if (typeof value.speaker === "boolean") { setSpeaker(value.speaker); }
    timed = !!value.timed;
    syncMotion();
    if (timed) { queue = []; awaiting = []; stop(); paint(); return; }
    paint();
    if (!speaker) { return; }
    cueMotion(value.type, (value.game || game) + ":" + (value.key || value.type));
    if (!ready) {
      awaiting.push({ game: value.game || game, type: value.type, key: value.key, speaker: value.speaker });
      if (awaiting.length > 3) { awaiting.shift(); }
      return;
    }
    var group = lines[value.game || game], text = group && group[value.type];
    if (!text) { return; }
    var key = (value.game || game) + ":" + (value.key || value.type);
    if (seen[key]) { return; }
    // Phase changes cancel old commentary; rules and introductions may be heard in sequence.
    if (value.type !== "intro" && value.type !== "rules") { queue = []; stop(); }
    request(text, { key: key, type: value.type });
  }
  function setSpeaker(value) {
    var next = !!value;
    if (speaker === next) { return; }
    speaker = next;
    if (!speaker) { queue = []; awaiting = []; stop(); }
    syncMotion(); paint();
  }
  function unlock() {
    if (unlocked) { return; }
    unlocked = true; paint(); drain();
  }
  function setVoice(value) {
    enabled = value;
    try { localStorage.setItem("dessie_voice", enabled ? "on" : "off"); } catch (e) {}
    if (!enabled) { queue = []; stop(); }
    else if (last && !last.silent && (!last.expiresAt || Date.now() < last.expiresAt) && !timed && speaker && !current && !queue.length) { queue.push(last); }
    paint(); drain();
  }
  window.DessieHost = {
    event: event,
    say: function (text, options) {
      if (options && options.type && !options.silent && (!options.expiresAt || Date.now() < options.expiresAt)) { cueMotion(options.type, options.key); }
      request(text, options);
    },
    quiet: quiet,
    setGame: function (slug) { if (typeof slug === "string") { game = slug; } },
    setSpeaker: setSpeaker,
    stop: function () { queue = []; awaiting = []; stop(); },
    // TV viewers use this before joining or leaving a room.
    cancel: function () { queue = []; awaiting = []; stop(); }
  };
  var previousDone = window.__ttsDone;
  window.__ttsDone = function () { if (androidDone) { androidDone(); } if (typeof previousDone === "function") { previousDone(); } };
  function gesture(e) { if (voiceButton && (e.target === voiceButton || voiceButton.contains(e.target))) { return; } unlock(); }
  document.addEventListener("pointerdown", gesture, { passive: true, capture: true });
  document.addEventListener("keydown", gesture, true);
  window.addEventListener("pagehide", function () { queue = []; stop(); eachActor("destroy"); actorBoxes = []; });
  window.addEventListener("pageshow", function (event) {
    if (event.persisted) { motion = { type: "idle", key: "" }; motionKey = ""; mountActors(); }
  });

  function mount() {
    var css = document.createElement("link"); css.rel = "stylesheet"; css.href = url("games/dessie/host.css?v=dessie-motion-1"); document.head.appendChild(css);
    panel = document.createElement("aside"); panel.className = "dessie-host"; panel.setAttribute("aria-label", "Seanie, your host");
    panel.innerHTML = '<div class="dh-figure" aria-hidden="true"><svg class="host" xmlns="http://www.w3.org/2000/svg"></svg></div><div class="dh-words"><b>Seanie</b><p class="dh-caption" aria-live="polite"></p></div><nav class="dh-actions" aria-label="Host controls"><button type="button" class="dh-voice" data-remote></button><button type="button" class="dh-rules" data-remote>Rules</button><a class="dh-menu" data-remote>Game menu</a></nav>';
    caption = panel.querySelector(".dh-caption"); voiceButton = panel.querySelector(".dh-voice"); figure = panel.querySelector(".dh-figure"); pose = panel.querySelector("svg.host");
    var menu = panel.querySelector(".dh-menu"), target = script && script.getAttribute("data-dessie-menu");
    menu.href = target || url("games/" + (app ? "?app=1" : ""));
    menu.addEventListener("click", function () { queue = []; stop(); });
    voiceButton.addEventListener("click", function () { if (!speaker) { return; } var wasLocked = !unlocked; unlock(); setVoice(wasLocked && enabled ? true : !enabled); });
    panel.querySelector(".dh-rules").addEventListener("click", function () { unlock(); queue = []; stop(); timed = false; syncMotion(); paint(); var group = lines[game]; if (group) { cueMotion("rules", "manual-rules:" + Date.now()); request(group.rules, { key: "manual-rules:" + Date.now(), type: "rules" }); } });
    var slot = document.querySelector("[data-dessie-host-slot]");
    if (slot) { slot.appendChild(panel); } else { document.body.insertBefore(panel, document.body.firstChild); }
    if (window.Dessie2D) { mountActors(); }
    else {
      var sprites = document.createElement("script"); sprites.src = url("quizshow/dessie2d.js?v=dessie-motion-1");
      sprites.onload = mountActors;
      document.head.appendChild(sprites);
    }
    paint(); drain();
  }
  if (document.readyState === "loading") { document.addEventListener("DOMContentLoaded", mount, { once: true }); } else { mount(); }
  function json(path) {
    return new Promise(function (resolve, reject) {
      var timeout = setTimeout(function () { reject(new Error("Host asset timed out")); }, 6000);
      fetch(url(path), { cache: "no-cache" }).then(function (response) { if (!response.ok) { throw new Error("Unavailable host asset"); } return response.json(); })
        .then(function (data) { clearTimeout(timeout); resolve(data); }, function (error) { clearTimeout(timeout); reject(error); });
    });
  }
  Promise.all([
    json("games/dessie/lines.json").then(function (data) { lines = data; }).catch(function () {}),
    json("quizshow/voice/manifest.json").then(function (data) { manifest = data; loadMatchers(); }).catch(function () {})
  ]).then(function () {
    ready = true;
    var pending = awaiting; awaiting = [];
    pending.forEach(event); drain();
  });
}());

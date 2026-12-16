const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const vm = require("node:vm");
const path = require("node:path");
const source = fs.readFileSync(path.join(__dirname, "host.js"), "utf8");
const allLines = JSON.parse(fs.readFileSync(path.join(__dirname, "lines.json"), "utf8"));

function node(tag = "DIV") {
  const handlers = {}, children = {}, attrs = {}, classes = new Set();
  return {
    tagName: tag, textContent: "", hidden: false, disabled: false, innerHTML: "", children, attrs,
    classList: { add: x => classes.add(x), remove: x => classes.delete(x), contains: x => classes.has(x) },
    appendChild() {}, insertBefore() {}, removeAttribute(key) { delete attrs[key]; },
    setAttribute(key, value) { attrs[key] = value; }, getAttribute(key) { return attrs[key] || null; },
    querySelector(key) { return children[key] || (children[key] = node(key)); },
    contains(child) { return child === this; },
    addEventListener(type, fn) { (handlers[type] ||= []).push(fn); },
    fire(type, event = {}) { for (const fn of handlers[type] || []) fn({ target: this, ...event }); }
  };
}
function harness({ search = "", clips = true, rejectAudio = false, externalActors = 0, deferEngine = false, customManifest = null, missingClip = "", deferClips = false } = {}) {
  const doc = node(), win = node(), played = [], spoken = [], timers = new Map(), storage = {};
  let serial = 0, panel, cancelled = 0;
  const actorCalls = [], actors = [], externals = Array.from({ length: externalActors }, () => node()), scripts = [], clipFetches = [];
  const firstText = allLines.thirty.intro;
  doc.currentScript = { src: "https://example.test/games/dessie/host.js", getAttribute: name => name === "data-dessie-game" ? "thirty" : null };
  doc.readyState = "loading"; doc.head = node(); doc.body = node();
  doc.createElement = tag => { const el = node(tag); if (tag === "aside") panel = el; return el; };
  doc.querySelector = () => null;
  doc.querySelectorAll = () => externals;
  doc.head.appendChild = el => { scripts.push(el); };
  function installEngine() {
    win.Dessie2D = { mount(box) {
      if (box.dessieActor) return true;
      const actor = { calls: [], box };
      for (const method of ["setCue", "setTalking", "setAudio", "setLevel", "pause", "resume", "destroy"]) actor[method] = value => { actor.calls.push({ method, value }); actorCalls.push({ actor, method, value }); if (method === "destroy") delete box.dessieActor; };
      box.dessieActor = actor; actors.push(actor); return true;
    } };
  }
  const manifest = customManifest || { clips: {}, durations: {} };
  if (clips && !customManifest) for (const [i, text] of Object.values(allLines.thirty).entries()) {
    const file = (i + 1).toString(16).padStart(16, "0") + ".mp3";
    manifest.clips[text] = file; manifest.durations[file] = 12;
  }
  function Audio(src) {
    this.src = src; this.paused = false;
    this.play = () => { played.push(this); return rejectAudio ? Promise.reject(new Error("unavailable")) : Promise.resolve(); };
    this.pause = () => { this.paused = true; }; this.load = () => {}; this.removeAttribute = () => {};
  }
  const context = {
    document: doc, window: win, location: { href: "https://example.test/games/thirty.html" + search, search },
    localStorage: { getItem: key => storage[key], setItem: (key, value) => { storage[key] = value; } },
    URL, URLSearchParams, Audio, Date, Promise,
    setTimeout: (fn, delay) => { timers.set(++serial, { fn, delay }); return serial; }, clearTimeout: id => timers.delete(id),
    fetch: async url => {
      if (url.endsWith(".mp3")) {
        const reply = { ok: !url.endsWith(missingClip || "__none__"), arrayBuffer: async () => Uint8Array.from([1, 2, 3]).buffer };
        const item = { url, reply }; clipFetches.push(item);
        if (deferClips) return new Promise(resolve => { item.resolve = () => resolve(reply); });
        return reply;
      }
      return { ok: true, json: async () => url.endsWith("lines.json") ? allLines : manifest };
    },
    SpeechSynthesisUtterance: function (text) { this.text = text; }
  };
  Object.assign(win, {
    Audio, SpeechSynthesisUtterance: context.SpeechSynthesisUtterance,
    speechSynthesis: { cancel() { cancelled++; }, speak: utterance => spoken.push(utterance) },

  });
  if (!deferEngine) installEngine();
  vm.createContext(context); vm.runInContext(source, context);
  return {
    api: win.DessieHost, doc, win, played, spoken, storage, timers, firstText, actors, actorCalls, externals, clipFetches,
    loadEngine() { installEngine(); scripts.find(el => el.src && el.src.includes("dessie2d.js")).onload(); },
    get panel() { return panel; }, get caption() { return panel.children[".dh-caption"]; },
    get voice() { return panel.children[".dh-voice"]; }, get cancelled() { return cancelled; },
    async ready() { for (let i = 0; i < 10; i++) await Promise.resolve(); doc.fire("DOMContentLoaded"); },
    unlock() { doc.fire("keydown", { target: doc.body }); }
  };
}

test("the immediate API queues introductions safely until assets, DOM and a gesture are ready", async () => {
  const h = harness();
  const privateData = Object.defineProperty({}, "word", { get() { throw new Error("Private clue was read"); } });
  h.api.event({ game: "thirty", type: "intro", key: "start", detail: privateData });
  h.api.event({ game: "thirty", type: "rules", key: "rules", detail: privateData });
  assert.equal(h.played.length, 0);
  await h.ready(); assert.equal(h.played.length, 0);
  h.unlock(); assert.equal(h.played.length, 1); assert.equal(h.caption.textContent, allLines.thirty.intro);
  h.played[0].onended(); assert.equal(h.played.length, 2); assert.equal(h.caption.textContent, allLines.thirty.rules);
  assert.ok([...h.timers.values()].some(t => t.delay === 18000), "manifest seconds are converted to milliseconds");
});

test("a timed phase immediately cancels audio and hides the host, including on duplicate events", async () => {
  const h = harness(); await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "same" }); assert.equal(h.played.length, 1);
  h.api.event({ type: "ready", key: "same", timed: true });
  assert.equal(h.played[0].paused, true); assert.equal(h.panel.hidden, true);
  assert.equal(h.timers.size, 0);
  h.api.event({ type: "timeup", key: "end" });
  assert.equal(h.panel.hidden, false); assert.equal(h.played.length, 2);
});

test("non-host events cancel pending narration and never speak their details", async () => {
  const h = harness(); h.api.event({ type: "intro", key: "waiting" });
  h.api.event({ type: "lobby", key: "guest", speaker: false, detail: "SECRET ROLE" });
  await h.ready(); h.unlock(); assert.equal(h.played.length, 0); assert.equal(h.api.quiet(), true);
  h.api.event({ type: "ready", key: "guest2", speaker: false }); assert.equal(h.played.length, 0);
  h.api.event({ type: "ready", key: "host", speaker: true }); assert.equal(h.played.length, 1);
  assert.equal(h.caption.textContent.includes("SECRET"), false);
});

test("quiet phones keep captions, and the voice button enables speech with one click", async () => {
  const h = harness({ search: "?quiet=1" }); await h.ready(); h.unlock();
  h.api.event({ type: "intro", key: "quiet" });
  assert.equal(h.played.length, 0); assert.equal(h.api.quiet(), true); assert.equal(h.caption.textContent, h.firstText);
  h.doc.fire("pointerdown", { target: h.voice }); h.voice.fire("click");
  assert.equal(h.api.quiet(), false); assert.equal(h.played.length, 1); assert.equal(h.storage.dessie_voice, "on");
  h.voice.fire("click"); assert.equal(h.played[0].paused, true); assert.equal(h.api.quiet(), true);
});

test("the first Enable voice click does not immediately mute an unlocked gesture", async () => {
  const h = harness(); await h.ready(); h.api.event({ type: "intro", key: "start" });
  assert.equal(h.voice.textContent, "Enable voice");
  h.doc.fire("pointerdown", { target: h.voice }); h.voice.fire("click");
  assert.equal(h.api.quiet(), false); assert.equal(h.voice.textContent, "Voice on"); assert.equal(h.played.length, 1);
});

test("missing and rejected recordings fall back to device speech once, while duplicate phase updates stay silent", async () => {
  for (const options of [{ clips: false }, { rejectAudio: true }]) {
    const h = harness(options); await h.ready(); h.unlock();
    h.api.event({ type: "ready", key: "turn1" });
    for (let i = 0; i < 5; i++) await Promise.resolve();
    assert.equal(h.spoken.length, 1); assert.equal(h.spoken[0].text, allLines.thirty.ready);
    h.api.event({ type: "ready", key: "turn1", detail: "SECRET" }); assert.equal(h.spoken.length, 1);
    h.api.event({ type: "turn", key: "active", timed: true }); assert.equal(h.timers.size, 0);
  }
});

test("starting a timed phase before assets load prevents stale introduction playback", async () => {
  const h = harness(); h.api.event({ type: "intro", key: "start" }); h.api.event({ type: "turn", key: "live", timed: true });
  await h.ready(); h.unlock(); assert.equal(h.played.length, 0); assert.equal(h.panel.hidden, true);
});


test("all visible host figures perform public cues while muted, without pretending to speak", async () => {
  const h = harness({ search: "?quiet=1", externalActors: 2 });
  h.api.event({ type: "intro", key: "welcome", detail: "PRIVATE_WORD" });
  await h.ready();
  assert.equal(h.actors.length, 3);
  assert.equal(h.panel.classList.contains("dh-external"), true);
  for (const actor of h.actors) {
    assert.ok(actor.calls.some(call => call.method === "setCue" && call.value === "intro"));
    assert.equal(actor.calls.some(call => call.method === "setTalking" && call.value === true), false);
    assert.equal(JSON.stringify(actor.calls.map(call => call.value)).includes("PRIVATE_WORD"), false);
  }
  assert.equal(h.played.length, 0);
});

test("the mouth starts on actual clip playback and closes while stalled and after completion", async () => {
  const h = harness({ externalActors: 1 }); await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "ready" });
  const clip = h.played[0], actor = h.actors[0];
  assert.equal(actor.calls.some(call => call.method === "setTalking" && call.value === true), false);
  clip.onplaying();
  assert.equal(actor.calls.at(-1).method, "setTalking"); assert.equal(actor.calls.at(-1).value, true);
  assert.ok(actor.calls.some(call => call.method === "setAudio" && call.value === clip));
  clip.onwaiting(); assert.equal(actor.calls.at(-1).value, false);
  clip.onplaying(); clip.onended();
  assert.equal(actor.calls.at(-1).method, "setTalking"); assert.equal(actor.calls.at(-1).value, false);
});

test("timed play freezes and hides large figures, and a late playing event cannot restart them", async () => {
  const h = harness({ externalActors: 1 }); await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "ready" });
  const late = h.played[0].onplaying;
  h.api.event({ type: "turn", key: "active", timed: true });
  assert.equal(h.externals[0].hidden, true);
  const count = h.actorCalls.length; late(); assert.equal(h.actorCalls.length, count);
  assert.ok(h.actors.every(actor => actor.calls.some(call => call.method === "pause")));
  h.api.event({ type: "timeup", key: "expired" });
  assert.equal(h.externals[0].hidden, false);
  assert.ok(h.actors.every(actor => actor.calls.some(call => call.method === "resume")));
});

test("the laptop can retain a silent still host during questions", async () => {
  const h = harness({ externalActors: 1 });
  h.externals[0].setAttribute("data-dessie-timed-visible", "true");
  await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "before" });
  const count = h.played.length;
  h.api.event({ type: "turn", key: "question", timed: true });
  assert.equal(h.externals[0].hidden, false);
  assert.equal(h.panel.hidden, true);
  assert.equal(h.played.length, count);
  assert.ok(h.actors.every(actor => actor.calls.some(call => call.method === "pause")));
});

test("a late animation engine receives only the current public cue and timed state", async () => {
  const h = harness({ externalActors: 1, deferEngine: true }); await h.ready();
  h.api.event({ type: "intro", key: "old" });
  h.api.event({ type: "winner", key: "current" });
  h.loadEngine();
  assert.equal(h.actors.length, 2);
  assert.ok(h.actors.every(actor => actor.calls.some(call => call.method === "setCue" && call.value === "winner")));
  assert.equal(h.actorCalls.some(call => call.method === "setCue" && call.value === "intro"), false);
});

test("device speech starts animation on its start event and cancellation fences late callbacks", async () => {
  const h = harness({ clips: false }); await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "voice" });
  const utterance = h.spoken[0];
  assert.equal(h.actorCalls.some(call => call.method === "setTalking" && call.value === true), false);
  utterance.onstart();
  assert.equal(h.actorCalls.at(-1).value, true);
  h.api.event({ type: "turn", key: "active", timed: true });
  const count = h.actorCalls.length; utterance.onstart(); assert.equal(h.actorCalls.length, count);
});

test("page departure destroys every mounted figure and closes current mouth motion", async () => {
  const h = harness({ externalActors: 2 }); await h.ready(); h.unlock();
  h.api.event({ type: "ready", key: "voice" }); h.played[0].onplaying();
  h.win.fire("pagehide");
  assert.equal(h.actorCalls.filter(call => call.method === "destroy").length, 3);
  assert.equal(h.played[0].paused, true);
});


test("returning through the browser cache remounts idle figures without replaying old speech", async () => {
  const h = harness({ externalActors: 1 }); await h.ready(); h.unlock();
  h.api.event({ type: "winner", key: "old-win" }); h.played[0].onplaying();
  h.win.fire("pagehide");
  const before = h.actors.length, count = h.played.length;
  h.win.fire("pageshow", { persisted: true });
  assert.equal(h.actors.length, before + 2);
  assert.equal(h.played.length, count);
  assert.equal(h.actors.slice(before).some(actor => actor.calls.some(call => call.method === "setCue" && call.value === "winner")), false);
});

const realManifest = JSON.parse(fs.readFileSync(path.join(__dirname, "../../quizshow/voice/manifest.json"), "utf8"));
const catalog = require("../../quizshow/voice/catalog").load({ env: {} });
function display(template) {
  const names = { n: "Áine O'Brien", v: "C.J. (Junior)", s: "1,250", c: "Science & Nature" };
  return template.replace(/\{([nvsc])\}/g, (_, key) => names[key]);
}
async function settle() { for (let i = 0; i < 20; i++) await Promise.resolve(); }
function tick(h, delay) {
  const found = [...h.timers.entries()].find(([, timer]) => timer.delay === delay);
  assert.ok(found, "Expected a " + delay + "ms timer");
  h.timers.delete(found[0]); found[1].fn();
}

test("all 181 catalog captions, including player names, use their exact Ed recording", async () => {
  const h = harness({ customManifest: realManifest }); await h.ready(); h.unlock();
  assert.equal(catalog.items.length, 181);
  for (const [index, item] of catalog.items.entries()) {
    const text = display(item.t);
    h.api.say(text, { key: "catalog:" + index });
    assert.equal(h.caption.textContent, text);
    assert.equal(h.played.at(-1).src, "https://example.test/quizshow/voice/" + item.file, item.t);
    h.played.at(-1).onended();
  }
  assert.equal(h.played.length, 181);
  assert.equal(h.spoken.length, 0);
});

test("joined named captions preflight every clip, preserve names and play the recordings in order", async () => {
  const first = catalog.items.find(item => item.group === "joined");
  const second = catalog.items.find(item => item.group === "ready");
  const text = display(first.t) + " " + display(second.t);
  const h = harness({ customManifest: realManifest, externalActors: 1 }); await h.ready(); h.unlock();
  h.api.say(text, { key: "joined" });
  assert.equal(h.played.length, 0, "Wait until the complete sequence is available");
  await settle();
  assert.deepEqual(h.clipFetches.map(item => item.url.split("/").at(-1)), [first.file, second.file]);
  assert.equal(h.played.length, 1);
  assert.ok(h.played[0].src.endsWith(first.file));
  const lateError = h.played[0].onerror, latePlaying = h.played[0].onplaying;
  h.played[0].onplaying(); h.played[0].onended();
  assert.equal(h.actors[0].calls.at(-1).value, false, "The mouth closes between recordings");
  tick(h, 180);
  assert.equal(h.played.length, 2);
  assert.ok(h.played[1].src.endsWith(second.file));
  lateError(); latePlaying();
  assert.equal(h.spoken.length, 0, "An old clip cannot fail or animate over the next clip");
  h.played[1].onended();
  assert.equal(h.caption.textContent, text);
  assert.equal(h.spoken.length, 0);
});

test("a missing joined clip falls back once to the complete caption before playing either file", async () => {
  const first = catalog.items.find(item => item.group === "outro");
  const second = catalog.items.find(item => item.group === "again");
  const text = display(first.t) + " " + display(second.t);
  const h = harness({ customManifest: realManifest, missingClip: second.file }); await h.ready(); h.unlock();
  h.api.say(text, { key: "missing" }); await settle();
  assert.equal(h.played.length, 0);
  assert.equal(h.spoken.length, 1);
  assert.equal(h.spoken[0].text, text);
  await settle(); assert.equal(h.spoken.length, 1);
});

test("an unmatched suffix and an unsafe manifest filename use full device speech without fetching arbitrary URLs", async () => {
  const known = catalog.items.find(item => item.group === "open");
  const h = harness({ customManifest: realManifest }); await h.ready(); h.unlock();
  const full = known.t + " Please check the spare laptop before continuing.";
  h.api.say(full, { key: "suffix" });
  assert.equal(h.played.length, 0); assert.equal(h.spoken[0].text, full);
  const unsafe = harness({ customManifest: { clips: { "Hello.": "../../private.txt" }, durations: {} } });
  await unsafe.ready(); unsafe.unlock(); unsafe.api.say("Hello.", { key: "unsafe" });
  assert.equal(unsafe.played.length, 0); assert.equal(unsafe.clipFetches.length, 0); assert.equal(unsafe.spoken[0].text, "Hello.");
});

test("late joined preload results and a cancelled gap cannot restart narration during timed play", async () => {
  const first = catalog.items.find(item => item.group === "open");
  const second = catalog.items.find(item => item.group === "lobby");
  const text = first.t + " " + second.t;
  const pending = harness({ customManifest: realManifest, deferClips: true }); await pending.ready(); pending.unlock();
  pending.api.say(text, { key: "old" });
  assert.equal(pending.clipFetches.length, 2);
  pending.api.event({ type: "turn", key: "active", timed: true });
  pending.clipFetches.forEach(item => item.resolve()); await settle();
  assert.equal(pending.played.length, 0); assert.equal(pending.spoken.length, 0); assert.equal(pending.timers.size, 0);

  const gap = harness({ customManifest: realManifest }); await gap.ready(); gap.unlock();
  gap.api.say(text, { key: "gap" }); await settle();
  const oldPlaying = gap.played[0].onplaying;
  gap.played[0].onended();
  const next = [...gap.timers.values()].find(timer => timer.delay === 180).fn;
  gap.api.event({ type: "turn", key: "active", timed: true });
  next(); oldPlaying();
  assert.equal(gap.played.length, 1); assert.equal(gap.timers.size, 0);
  assert.equal(gap.actorCalls.some(call => call.method === "setTalking" && call.value === true), false);
});

test('old laptop commentary keeps its caption without speaking after voice is enabled', async () => {
  const h = harness(); await h.ready();
  h.api.say(h.firstText, { key: 'old-caption', silent: true, expiresAt: Date.now() - 1 });
  h.unlock(); assert.equal(h.played.length, 0); assert.equal(h.caption.textContent, h.firstText);
  h.voice.fire('click'); h.voice.fire('click'); assert.equal(h.played.length, 0);
});
test('a laptop speech cue that expires before the user unlocks sound is discarded', async () => {
  const h = harness(); await h.ready();
  h.api.say(h.firstText, { key: 'expired-queue', expiresAt: Date.now() + 10 });
  await new Promise(resolve => setTimeout(resolve, 30));
  h.unlock(); assert.equal(h.played.length, 0); assert.equal(h.caption.textContent, h.firstText);
});

test('public laptop commentary can cue its reaction while expired captions do not replay a gesture', async () => {
  const h = harness(); await h.ready();
  h.api.say(h.firstText, { key: 'public-win', type: 'winner' });
  assert.ok(h.actorCalls.some(call => call.method === 'setCue' && call.value === 'winner'));
  const count = h.actorCalls.filter(call => call.method === 'setCue').length;
  h.api.say(h.firstText, { key: 'old-win', type: 'winner', silent: true, expiresAt: Date.now() - 1 });
  assert.equal(h.actorCalls.filter(call => call.method === 'setCue').length, count);
});

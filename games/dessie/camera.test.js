const test = require("node:test");
const assert = require("node:assert/strict");
const { create } = require("./camera.js");

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function track(kind) {
  return { kind, enabled: true, readyState: "live", stops: 0,
    stop() { this.stops++; this.readyState = "ended"; },
    addEventListener() {}, removeEventListener() {} };
}
function stream(video = true) {
  const tracks = [track("audio"), ...(video ? [track("video")] : [])];
  return { getTracks: () => tracks, getAudioTracks: () => tracks.filter(t => t.kind === "audio"),
    getVideoTracks: () => tracks.filter(t => t.kind === "video"), addTrack(t) { tracks.push(t); } };
}
function eventTarget() {
  const events = new Map();
  return { addEventListener(type, fn) { if (!events.has(type)) events.set(type, new Set()); events.get(type).add(fn); },
    removeEventListener(type, fn) { events.get(type)?.delete(fn); },
    fire(type, value = {}) { for (const fn of [...(events.get(type) || [])]) fn(value); }, events };
}
async function flush() { await new Promise(resolve => setImmediate(resolve)); }
async function until(predicate, message) {
  for (let i = 0; i < 20; i++) { if (predicate()) return; await flush(); }
  assert.ok(predicate(), message);
}
function fixture({ media, getClient, config, initialMicrophone } = {}) {
  const requests = [], channels = [], removed = [], peers = [], timers = new Map(), toasts = [];
  let timerId = 0, clientReads = 0;
  const local = stream();
  const win = eventTarget(), doc = eventTarget();
  class Peer {
    constructor(options) { this.options = options; this.tracks = []; this.connectionState = "new"; this.signalingState = "stable"; this.closed = false; peers.push(this); }
    addTrack(track, stream) { this.tracks.push({ track, stream }); }
    createOffer() { return Promise.resolve({ type: "offer", sdp: "test-offer" }); }
    createAnswer() { return Promise.resolve({ type: "answer", sdp: "test-answer" }); }
    setLocalDescription(description) { this.localDescription = description; this.signalingState = description.type === "offer" ? "have-local-offer" : "stable"; return Promise.resolve(); }
    setRemoteDescription(description) { this.remoteDescription = description; this.signalingState = description.type === "offer" ? "have-remote-offer" : "stable"; return Promise.resolve(); }
    addIceCandidate(candidate) { (this.candidates ||= []).push(candidate); return Promise.resolve(); }
    close() { this.closed = true; this.connectionState = "closed"; }
  }
  Object.assign(win, {
    document: doc, navigator: { mediaDevices: { getUserMedia(constraints) {
      requests.push(constraints); return media ? media(constraints, requests.length) : Promise.resolve(local);
    } } },
    RTCPeerConnection: Peer, MediaStream: function (tracks = []) {
      return { getTracks: () => tracks, getAudioTracks: () => tracks.filter(t => t.kind === "audio"),
        getVideoTracks: () => tracks.filter(t => t.kind === "video"), addTrack(t) { tracks.push(t); } };
    },
    setTimeout(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms, interval: false }); return id; },
    clearTimeout(id) { timers.delete(id); },
    setInterval(fn, ms) { const id = ++timerId; timers.set(id, { fn, ms, interval: true }); return id; },
    clearInterval(id) { timers.delete(id); },
    matchMedia() { return { matches: false }; }
  });
  const client = {
    channel(name, options) {
      const channel = { name, options, sent: [],
        on(type, filter, fn) { assert.equal(type, "broadcast"); this.message = fn; this.filter = filter; return this; },
        subscribe(fn) { this.status = fn; return this; },
        send(message) { this.sent.push(message); return Promise.resolve("ok"); },
        unsubscribe() { this.unsubscribed = true; return Promise.resolve("ok"); }
      };
      channels.push(channel); return channel;
    },
    removeChannel(channel) { removed.push(channel); return Promise.resolve("ok"); }
  };
  const camera = create({ window: win, document: doc, ui: false, layout: false, myId: "alice",
    initialMicrophone, config: config || {}, getClient: async () => { clientReads++; return getClient ? getClient() : client; },
    toast: text => toasts.push(text) });
  return { camera, win, doc, local, requests, channels, removed, peers, timers, toasts, client,
    get clientReads() { return clientReads; } };
}
async function connect(f, code = "ABCDE", name = "Alice") {
  const pending = f.camera.start(code, name);
  await until(() => f.channels.length > 0, "camera created a signaling channel");
  f.channels.at(-1).status("SUBSCRIBED");
  assert.equal(await pending, true);
  return f.channels.at(-1);
}

test("a phone call starts muted before signaling and still allows an explicit unmute", async () => {
  const f = fixture({ initialMicrophone: false });
  const pending = f.camera.start("ABCD", "Phone");
  await until(() => f.channels.length > 0, "camera created signaling channel");
  assert.equal(f.local.getAudioTracks()[0].enabled, false, "microphone is disabled before joining the call");
  assert.equal(f.local.getVideoTracks()[0].enabled, true);
  f.channels[0].status("SUBSCRIBED"); await pending;
  assert.equal(f.camera.mic, false); assert.equal(f.channels[0].sent[0].payload.t, "hello");
  assert.equal(f.local.getAudioTracks()[0].enabled, false);
  f.camera.setMicrophone(true); assert.equal(f.local.getAudioTracks()[0].enabled, true);
  f.camera.destroy(); assert.equal(f.local.getTracks().every(track => track.readyState === "ended"), true);
});

test("constructing a camera does not request media, open a room or start timers", () => {
  const f = fixture();
  assert.equal(f.requests.length, 0); assert.equal(f.clientReads, 0);
  assert.equal(f.channels.length, 0); assert.equal(f.timers.size, 0);
  assert.equal(f.camera.on, false); assert.equal(f.camera.pending, false);
  f.camera.destroy();
});

test("leaving while camera permission is pending stops tracks that arrive later", async () => {
  const permission = deferred(), f = fixture({ media: () => permission.promise });
  const pending = f.camera.start("ABCDE", "Alice");
  await until(() => f.requests.length === 1, "media permission was requested");
  f.camera.stop(); permission.resolve(f.local);
  assert.equal(await pending, false);
  assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  assert.equal(f.channels.length, 0); assert.equal(f.camera.on, false); assert.equal(f.camera.pending, false);
  f.camera.destroy();
});

test("leaving before the connection service resolves never opens a microphone", async () => {
  const service = deferred(), f = fixture({ getClient: () => service.promise });
  const pending = f.camera.start("ABCDE", "Alice"); await flush();
  f.camera.stop(); service.resolve(f.client);
  assert.equal(await pending, false);
  assert.equal(f.requests.length, 0); assert.equal(f.channels.length, 0);
  f.camera.destroy();
});

test("blocked camera permissions produce an actionable error and do not silently retry", async () => {
  const blocked = Object.assign(new Error("denied"), { name: "NotAllowedError" });
  const f = fixture({ media: () => Promise.reject(blocked) });
  await assert.rejects(f.camera.start("ABCDE", "Alice"), /allow|blocked|permission/i);
  assert.equal(f.requests.length, 1); assert.equal(f.channels.length, 0);
  assert.equal(f.camera.on, false); assert.equal(f.camera.pending, false); assert.equal(f.timers.size, 0);
  f.camera.destroy();
});

test("a missing camera can fall back to microphone-only play", async () => {
  const audio = stream(false), f = fixture({ media: (_, count) => count === 1
    ? Promise.reject(Object.assign(new Error("camera absent"), { name: "NotFoundError" })) : Promise.resolve(audio) });
  await connect(f);
  assert.equal(f.requests.length, 2); assert.equal(f.camera.on, true); assert.equal(f.camera.cam, false);
  assert.equal(f.camera.local, audio); assert.equal(audio.getAudioTracks()[0].enabled, true);
  f.camera.stop(); assert.equal(audio.getTracks().every(t => t.stops >= 1), true);
  f.camera.destroy();
});

test("a failed initial signaling subscription releases the acquired microphone and camera", async () => {
  const f = fixture(), pending = f.camera.start("ABCDE", "Alice");
  await until(() => f.channels.length === 1, "signaling started");
  f.channels[0].status("CHANNEL_ERROR");
  await assert.rejects(pending, /connect|signal|camera/i);
  assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  assert.equal(f.removed.includes(f.channels[0]), true);
  assert.equal(f.camera.on, false); assert.equal(f.camera.pending, false); assert.equal(f.timers.size, 0);
  f.camera.destroy();
});

test("microphone and camera controls change only the requested tracks until leave", async () => {
  const f = fixture(), channel = await connect(f);
  assert.equal(channel.name, "vid_ABCDE");
  f.camera.setMicrophone(false);
  assert.equal(f.local.getAudioTracks()[0].enabled, false); assert.equal(f.local.getVideoTracks()[0].enabled, true);
  f.camera.setCamera(false);
  assert.equal(f.local.getVideoTracks()[0].enabled, false);
  assert.equal(f.local.getTracks().every(t => t.stops === 0), true);
  f.camera.setMicrophone(true); f.camera.setCamera(true);
  assert.equal(f.local.getTracks().every(t => t.enabled), true);
  f.camera.stop(); assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  f.camera.destroy();
});

test("leave closes peer connections, releases devices and removes signaling and timers", async () => {
  const f = fixture(), channel = await connect(f);
  channel.message({ payload: { t: "hello", from: "zoe", name: "Zoe" } }); await flush();
  assert.equal(f.peers.length, 1); assert.equal(f.peers[0].tracks.length, 2);
  f.camera.stop();
  assert.equal(f.peers.every(peer => peer.closed), true);
  assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  assert.equal(f.removed.includes(channel), true); assert.equal(f.timers.size, 0); assert.equal(f.camera.on, false);
  channel.message({ payload: { t: "hello", from: "late", name: "Late visitor" } });
  assert.equal(f.peers.length, 1, "a stale signal cannot recreate a peer after leave");
  f.camera.destroy();
});

test("old subscriptions cannot join peers into a new room", async () => {
  const f = fixture(), old = await connect(f); f.camera.stop();
  // A fresh device stream represents a new getUserMedia grant after leaving.
  const nextStream = stream(); f.win.navigator.mediaDevices.getUserMedia = constraints => { f.requests.push(constraints); return Promise.resolve(nextStream); };
  const pending = f.camera.start("FGHJK", "Alice");
  await until(() => f.channels.length === 2, "new room channel was created");
  f.channels[1].status("SUBSCRIBED"); assert.equal(await pending, true);
  old.message({ payload: { t: "hello", from: "old-room-player", name: "Old room" } }); old.status("SUBSCRIBED"); await flush();
  assert.equal(f.peers.length, 0); assert.equal(f.camera.code, "FGHJK"); assert.equal(f.camera.on, true);
  f.camera.stop(); assert.equal(nextStream.getTracks().every(t => t.stops >= 1), true);
  f.camera.destroy();
});

test("page departure stops active capture and destroy removes its lifecycle listener", async () => {
  const f = fixture(); await connect(f);
  f.win.fire("pagehide");
  assert.equal(f.camera.on, false); assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  f.camera.destroy(); assert.equal(f.win.events.get("pagehide")?.size || 0, 0);
});

test("double-starting the same room while permission is pending opens devices only once", async () => {
  const permission = deferred(), f = fixture({ media: () => permission.promise });
  const first = f.camera.start("ABCDE", "Alice");
  await until(() => f.requests.length === 1, "first permission request started");
  const second = f.camera.start("ABCDE", "Alice"); await flush();
  assert.equal(f.requests.length, 1);
  permission.resolve(f.local);
  await until(() => f.channels.length === 1, "one shared signaling subscription was created");
  f.channels[0].status("SUBSCRIBED");
  assert.equal(await first, true); assert.equal(await second, true);
  assert.equal(f.channels.length, 1); f.camera.destroy();
});

test("a late abandoned permission grant cannot replace or stop the new room's devices", async () => {
  const oldPermission = deferred(), nextStream = stream();
  const f = fixture({ media: (_, count) => count === 1 ? oldPermission.promise : Promise.resolve(nextStream) });
  const oldStart = f.camera.start("ABCDE", "Alice");
  await until(() => f.requests.length === 1, "old room permission started");
  f.camera.stop(); const nextStart = f.camera.start("FGHJK", "Alice");
  await until(() => f.channels.length === 1, "new room signaling started");
  f.channels[0].status("SUBSCRIBED"); assert.equal(await nextStart, true);
  oldPermission.resolve(f.local); assert.equal(await oldStart, false);
  assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  assert.equal(nextStream.getTracks().every(t => t.stops === 0), true);
  assert.equal(f.camera.local, nextStream); assert.equal(f.camera.code, "FGHJK"); assert.equal(f.camera.on, true);
  f.camera.destroy();
});

test("an abandoned service result cannot replace the client used to clean up a newer room", async () => {
  const oldService = deferred(), wrongRemovals = [];
  let reads = 0;
  const staleClient = { channel() { throw new Error("An abandoned client must never open a channel"); },
    removeChannel(channel) { wrongRemovals.push(channel); return Promise.resolve(); } };
  const f = fixture({ getClient: () => ++reads === 1 ? oldService.promise : Promise.resolve(f.client) });
  const oldStart = f.camera.start("ABCDE", "Alice"); await flush();
  f.camera.stop(); const nextStart = f.camera.start("FGHJK", "Alice");
  await until(() => f.channels.length === 1, "new room channel was created with the active service");
  const channel = f.channels[0]; channel.status("SUBSCRIBED"); assert.equal(await nextStart, true);
  oldService.resolve(staleClient); assert.equal(await oldStart, false);
  f.camera.stop();
  assert.equal(f.removed.includes(channel), true, "the active service removes its own channel");
  assert.equal(wrongRemovals.length, 0, "an older awaited client cannot steal channel cleanup");
  assert.equal(f.requests.length, 1, "the abandoned room did not request media");
  f.camera.destroy();
});

test("leaving cancels a relay lookup even when its fetch ignores abort", async () => {
  const relay = deferred(), fetches = [], f = fixture({ config: { relayUrl: "https://relay.example.test/ice" } });
  f.win.AbortController = AbortController;
  f.win.fetch = (url, options) => { fetches.push({ url, options }); return relay.promise; };
  const pending = f.camera.start("ABCDE", "Alice");
  await until(() => fetches.length === 1, "relay configuration lookup started");
  f.camera.stop();
  const unsettled = Symbol("not settled");
  let deadline;
  const result = await Promise.race([pending, new Promise(resolve => { deadline = setTimeout(() => resolve(unsettled), 100); })]);
  clearTimeout(deadline);
  assert.equal(result, false, "leaving settles start without waiting for the remote fetch");
  assert.equal(fetches[0].options.signal.aborted, true);
  assert.equal(f.local.getTracks().every(t => t.stops >= 1), true);
  assert.equal(f.channels.length, 0); assert.equal(f.timers.size, 0);
  // An uncooperative provider may resolve later; it cannot start a call after leave.
  relay.resolve({ ok: true, json: async () => [{ urls: "turn:late.example.test" }] }); await flush();
  assert.equal(f.channels.length, 0); assert.equal(f.camera.on, false); assert.equal(f.camera.pending, false);
  f.camera.destroy();
});

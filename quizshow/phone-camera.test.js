const test = require('node:test');
const assert = require('node:assert/strict');
const cameraEngine = require('../games/dessie/camera.js');

function deferred() {
  let resolve, reject;
  const promise = new Promise((yes, no) => { resolve = yes; reject = no; });
  return { promise, resolve, reject };
}
function events() {
  const handlers = new Map();
  return { addEventListener(type, fn) { if (!handlers.has(type)) handlers.set(type, new Set()); handlers.get(type).add(fn); },
    removeEventListener(type, fn) { handlers.get(type)?.delete(fn); },
    fire(type, value = {}) { for (const fn of [...(handlers.get(type) || [])]) fn(value); } };
}
function node() {
  const classes = new Set(), attrs = {};
  return { ...events(), textContent: '', innerHTML: '', hidden: false, disabled: false, style: {}, children: [],
    classList: { add(...names) { names.forEach(name => classes.add(name)); }, remove(...names) { names.forEach(name => classes.delete(name)); },
      contains(name) { return classes.has(name); }, toggle(name, on) { if (on === undefined) on = !classes.has(name); if (on) classes.add(name); else classes.delete(name); return on; } },
    setAttribute(name, value) { attrs[name] = String(value); }, getAttribute(name) { return attrs[name] || null; },
    appendChild(child) { this.children.push(child); child.parentNode = this; }, removeChild(child) { this.children = this.children.filter(value => value !== child); child.parentNode = null; },
    querySelector() { return null; }, querySelectorAll() { return []; }, focus() {} };
}
function stream() {
  const tracks = ['audio', 'video'].map(kind => ({ kind, enabled: true, readyState: 'live', stops: 0,
    stop() { this.stops++; this.readyState = 'ended'; }, addEventListener() {}, removeEventListener() {} }));
  return { getTracks: () => tracks, getAudioTracks: () => tracks.filter(track => track.kind === 'audio'), getVideoTracks: () => tracks.filter(track => track.kind === 'video') };
}
async function flush() { await new Promise(resolve => setImmediate(resolve)); }
async function until(predicate, message) {
  for (let i = 0; i < 30; i++) { if (predicate()) return; await flush(); }
  assert.ok(predicate(), message);
}

// Exercise the real camera engine through the phone component. Only its video DOM
// is suppressed; permission requests, signalling, microphone state and teardown run.
function fixture({ media, loaded = true } = {}) {
  const ids = ['phone-play-shell', 'app', 'phone-camera', 'phone-camera-join', 'phone-camera-status', 'phone-camera-mount', 'phone-camera-title'];
  const elements = Object.fromEntries(ids.map(id => [id, node()]));
  elements.app.innerHTML = '<button id="bz">BUZZ!</button>';
  const win = events(), doc = events(), channels = [], calls = [], creations = [], mediaRequests = [], streams = [], peers = [], removed = [], timers = new Map(), signals = [];
  let timerID = 0, clientReads = 0;
  const client = {
    channel(name, options) {
      const channel = { name, options, sent: [], on(type, filter, fn) { this.receive = fn; return this; },
        subscribe(fn) { this.status = fn; return this; }, send(message) {
          this.sent.push(message); const local = calls.at(-1)?.local;
          signals.push({ message, audioEnabled: local?.getAudioTracks()[0]?.enabled }); return Promise.resolve('ok');
        } };
      channels.push(channel); return channel;
    },
    removeChannel(channel) { removed.push(channel); return Promise.resolve('ok'); }, removeAllChannels() { return Promise.resolve([]); },
    realtime: { disconnect() {} }, auth: { stopAutoRefresh() {} }
  };
  class Peer {
    constructor() { this.tracks = []; this.connectionState = 'new'; this.signalingState = 'stable'; peers.push(this); }
    addTrack(track) { this.tracks.push({ track, enabledAtAdd: track.enabled }); }
    createOffer() { return Promise.resolve({ type: 'offer', sdp: 'test-offer' }); }
    createAnswer() { return Promise.resolve({ type: 'answer', sdp: 'test-answer' }); }
    setLocalDescription(description) { this.localDescription = description; return Promise.resolve(); }
    setRemoteDescription(description) { this.remoteDescription = description; return Promise.resolve(); }
    addIceCandidate() { return Promise.resolve(); }
    close() { this.closed = true; this.connectionState = 'closed'; }
  }
  Object.assign(doc, { body: node(), head: node(), hidden: false, getElementById(id) { return elements[id] || null; }, createElement() { return node(); }, querySelector() { return null; } });
  Object.assign(win, { document: doc, location: { href: 'https://game.test/quizshow/play.html#ABCD', origin: 'https://game.test' },
    HB_ONLINE: { url: 'https://service.test', key: 'public' },
    supabase: { createClient() { clientReads++; return client; } },
    navigator: { mediaDevices: { getUserMedia(constraints) {
      mediaRequests.push(constraints); if (media) return media(constraints, mediaRequests.length);
      const local = stream(); streams.push(local); return Promise.resolve(local);
    } } }, RTCPeerConnection: Peer, matchMedia() { return { matches: false }; },
    setTimeout(fn, ms) { timers.set(++timerID, { fn, ms }); return timerID; }, clearTimeout(id) { timers.delete(id); },
    setInterval(fn, ms) { timers.set(++timerID, { fn, ms, interval: true }); return timerID; }, clearInterval(id) { timers.delete(id); },
    DessieCamera: { create(options) { creations.push(options); const call = cameraEngine.create({ ...options, window: win, document: doc, ui: false }); calls.push(call); return call; } }
  });
  const sdk = win.supabase; if (!loaded) delete win.supabase;
  const component = require('./phone-camera.js').mount(win);
  const detail = { code: 'ABCD', id: 'phone1', name: 'Niamh', joined: true, editing: false };
  function update(patch = {}) { win.fire('buzzer:state', { detail: { ...detail, ...patch } }); }
  function click() { return elements['phone-camera-join'].onclick(); }
  async function connect() {
    const before = channels.length, pending = click();
    await until(() => channels.length > before, 'camera signalling opened');
    channels.at(-1).status('SUBSCRIBED');
    await pending; await until(() => component.getCall()?.on, 'camera joined');
    return channels.at(-1);
  }
  return { win, doc, elements, channels, calls, creations, mediaRequests, streams, peers, removed, timers, signals, sdk, component, update, click, connect,
    get clientReads() { return clientReads; } };
}

test('phone cameras require both studio acknowledgement and an explicit press; buzzer markup remains independent', async t => {
  const f = fixture(); t.after(() => f.component.destroy());
  assert.equal(f.mediaRequests.length, 0); assert.equal(f.clientReads, 0); assert.equal(f.calls.length, 0);
  f.update({ joined: false });
  assert.equal(f.elements['phone-camera-join'].disabled, true);
  await f.click(); assert.equal(f.mediaRequests.length, 0);
  f.update();
  assert.equal(f.elements['phone-camera-join'].disabled, false);
  assert.equal(f.mediaRequests.length, 0); assert.equal(f.clientReads, 0);
  await f.connect();
  assert.equal(f.channels[0].name, 'qs_vid_ABCD', 'phone joins the existing laptop camera room');
  assert.equal(f.creations[0].layout, false);
  assert.equal(f.elements.app.innerHTML, '<button id="bz">BUZZ!</button>');
});

test('phone audio is muted before announcing the camera and before adding tracks to a laptop peer', async t => {
  const f = fixture(); t.after(() => f.component.destroy()); f.update();
  const channel = await f.connect();
  const hello = f.signals.find(value => value.message.payload.t === 'hello');
  assert.ok(hello); assert.equal(hello.audioEnabled, false);
  assert.equal(f.streams[0].getAudioTracks()[0].enabled, false);
  assert.equal(f.streams[0].getVideoTracks()[0].enabled, true);
  channel.receive({ payload: { t: 'hello', from: 'location_laptop', name: 'Living room' } }); await flush();
  assert.equal(f.peers.length, 1);
  assert.equal(f.peers[0].tracks.find(value => value.track.kind === 'audio').enabledAtAdd, false);
});

test('scores, questions and player name changes keep the same call and do not request the camera again', async t => {
  const f = fixture(); t.after(() => f.component.destroy()); f.update(); await f.connect();
  const call = f.component.getCall();
  for (let i = 0; i < 20; i++) f.update({ phase: i % 2 ? 'q' : 'rev', score: i * 100 });
  f.update({ name: 'Niamh again' });
  assert.equal(f.component.getCall(), call); assert.equal(call.on, true); assert.match(call.name, /^Niamh again/);
  assert.equal(f.mediaRequests.length, 1); assert.equal(f.calls.length, 1); assert.equal(f.channels.length, 1);
  assert.equal(f.streams[0].getTracks().every(track => track.stops === 0), true);
  assert.equal(f.elements.app.innerHTML, '<button id="bz">BUZZ!</button>');
});

test('changing rooms or player identity closes the old call and requires another explicit press', async t => {
  const f = fixture(); t.after(() => f.component.destroy()); f.update();
  const old = await f.connect();
  old.receive({ payload: { t: 'hello', from: 'location_laptop', name: 'Laptop' } }); await flush();
  f.update({ code: 'WXYZ' });
  assert.equal(f.streams[0].getTracks().every(track => track.stops >= 1), true);
  assert.equal(f.peers.every(peer => peer.closed), true); assert.equal(f.removed.includes(old), true);
  assert.equal(f.mediaRequests.length, 1, 'a room change must not silently open the camera');
  const next = await f.connect(); assert.equal(next.name, 'qs_vid_WXYZ');
  f.update({ code: 'WXYZ', id: 'phone2' });
  assert.equal(f.streams[1].getTracks().every(track => track.stops >= 1), true);
  const before = f.peers.length;
  old.receive({ payload: { t: 'hello', from: 'late_old_room', name: 'Late' } }); old.status('SUBSCRIBED'); await flush();
  assert.equal(f.peers.length, before); assert.equal(f.mediaRequests.length, 2);
});

test('camera permission denial shows recovery guidance and keeps the buzzer available', async t => {
  const f = fixture({ media: () => Promise.reject(Object.assign(new Error('blocked'), { name: 'NotAllowedError' })) });
  t.after(() => f.component.destroy()); f.update(); await f.click(); await flush();
  assert.equal(f.mediaRequests.length, 1); assert.equal(f.channels.length, 0);
  assert.match(f.elements['phone-camera-status'].textContent, /allow|blocked|permission/i);
  assert.equal(f.elements.app.innerHTML, '<button id="bz">BUZZ!</button>');
  assert.equal(f.elements['phone-camera-join'].disabled, false);
  f.update(); await flush(); assert.equal(f.mediaRequests.length, 1, 'state updates must not repeat a denied permission request');
});

test('cancelling a pending permission request releases late media and stale completion cannot restart the call', async t => {
  const permission = deferred(), late = stream(), f = fixture({ media: () => permission.promise });
  t.after(() => f.component.destroy()); f.update(); const pending = f.click();
  await until(() => f.mediaRequests.length === 1, 'camera permission requested');
  assert.match(f.elements['phone-camera-join'].textContent, /cancel/i);
  await f.click(); permission.resolve(late); await pending; await flush();
  assert.equal(late.getTracks().every(track => track.stops >= 1), true);
  assert.equal(f.channels.length, 0); assert.equal(f.component.getCall()?.on || false, false);
  assert.doesNotMatch(f.elements['phone-camera-join'].textContent, /leave|cancel/i);
  assert.equal(f.elements.app.innerHTML, '<button id="bz">BUZZ!</button>');
});

test('cancelling while the camera service is loading prevents a late script callback from requesting media', async t => {
  const f = fixture({ loaded: false }); t.after(() => f.component.destroy()); f.update(); f.click();
  await until(() => f.doc.head.children.length === 1, 'camera service loading');
  const script = f.doc.head.children[0], lateLoad = script.onload;
  assert.equal(new URL(script.src, f.win.location.href).origin, f.win.location.origin);
  f.click(); f.win.supabase = f.sdk; lateLoad(); await flush();
  assert.equal(f.clientReads, 0); assert.equal(f.mediaRequests.length, 0); assert.equal(f.channels.length, 0);
  assert.equal(f.timers.size, 0); assert.equal(f.component.getCall(), null);
});

test('changing rooms while permission is pending stops late tracks and ignores the old error', async t => {
  const permission = deferred(), late = stream(), f = fixture({ media: () => permission.promise });
  t.after(() => f.component.destroy()); f.update(); const pending = f.click();
  await until(() => f.mediaRequests.length === 1, 'camera permission requested');
  f.update({ code: 'WXYZ' }); const message = f.elements['phone-camera-status'].textContent;
  permission.resolve(late); await pending; await flush();
  assert.equal(late.getTracks().every(track => track.stops >= 1), true); assert.equal(f.channels.length, 0);
  assert.equal(f.elements['phone-camera-status'].textContent, message);
  assert.equal(f.elements['phone-camera-join'].disabled, false);
});

test('a late permission grant from a cancelled request cannot replace or stop a newer active call', async t => {
  const permission = deferred(), late = stream(), current = stream();
  const f = fixture({ media: (_, count) => count === 1 ? permission.promise : Promise.resolve(current) });
  t.after(() => f.component.destroy()); f.update(); f.click();
  await until(() => f.mediaRequests.length === 1, 'first permission request pending');
  f.click(); await f.connect();
  const active = f.component.getCall(), message = f.elements['phone-camera-status'].textContent;
  permission.resolve(late); await flush();
  assert.equal(late.getTracks().every(track => track.stops >= 1), true);
  assert.equal(current.getTracks().every(track => track.stops === 0), true);
  assert.equal(f.component.getCall(), active); assert.equal(active.on, true);
  assert.equal(f.elements['phone-camera-status'].textContent, message);
  assert.equal(f.channels.length, 1);
});

test('losing player acknowledgement closes the call, and later acknowledgement does not reopen media', async t => {
  const f = fixture(); t.after(() => f.component.destroy()); f.update(); await f.connect();
  f.update({ joined: false });
  assert.equal(f.streams[0].getTracks().every(track => track.stops >= 1), true);
  assert.equal(f.elements['phone-camera'].hidden, true);
  f.update(); await flush();
  assert.equal(f.mediaRequests.length, 1); assert.equal(f.elements['phone-camera-join'].disabled, false);
  assert.equal(f.component.getCall(), null);
});

test('leaving the page closes tracks and signalling; restoring it leaves cameras off until requested again', async t => {
  const f = fixture(); t.after(() => f.component.destroy()); f.update(); const old = await f.connect();
  f.win.fire('pagehide');
  assert.equal(f.streams[0].getTracks().every(track => track.stops >= 1), true); assert.equal(f.removed.includes(old), true);
  const sent = old.sent.length; old.status('SUBSCRIBED'); old.receive({ payload: { t: 'hello', from: 'stale_peer' } });
  f.win.fire('pageshow', { persisted: true }); f.update(); await flush();
  assert.equal(old.sent.length, sent); assert.equal(f.mediaRequests.length, 1); assert.equal(f.component.getCall()?.on || false, false);
  assert.equal(f.elements['phone-camera-join'].disabled, false);
});

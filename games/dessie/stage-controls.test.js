const test = require('node:test');
const assert = require('node:assert/strict');
const { attachHost, createDisplay, publicActions } = require('./stage-controls.js');

async function flush() { for (let i = 0; i < 6; i++) await Promise.resolve(); }
function harness({ custom = false, host = true, game = 'quiz' } = {}) {
  const channels = [], messages = [], timers = new Map(), events = new Map(), clicks = [];
  let serial = 0, clock = 100000, isHost = host;
  const room = { code: 'ABCDE', ver: 4, state: { phase: 'game', g: { phase: 'spin' } }, isHost: () => isHost };
  Object.defineProperty(room.state.g, 'answer', { get() { throw Error('private answer read'); } });
  const buttons = {
    spin: { disabled: false, hidden: false, getClientRects() { return [1]; }, click() { clicks.push('spin'); room.ver++; room.state.g.phase = 'question'; } },
    show: { disabled: false, hidden: false, getClientRects() { return [1]; }, click() { clicks.push('show'); room.ver++; room.state.g.phase = 'result'; } },
    ostart: { disabled: true, getClientRects() { return [1]; }, click() { clicks.push('ostart'); } },
    next: { hidden: true, click() { clicks.push('next'); } }
  };
  Object.defineProperty(buttons.spin, 'textContent', { get() { throw Error('button contents must never be broadcast'); } });
  const doc = { getElementById(id) { return buttons[id] || null; } };
  function win() {
    return { document: doc, setInterval(fn, ms) { const id = ++serial; timers.set(id, { fn, ms }); return id; }, clearInterval(id) { timers.delete(id); },
      addEventListener(type, fn) { if (!events.has(type)) events.set(type, new Set()); events.get(type).add(fn); },
      removeEventListener(type, fn) { events.get(type)?.delete(fn); } };
  }
  function client() {
    return { removed: [], disconnected: 0, realtime: { disconnect() {} }, auth: { stopAutoRefresh() {} },
      channel(name) {
        const ch = { name, active: false, on(_, __, cb) { this.receive = cb; return this; }, subscribe(cb) { this.status = cb; this.active = true; cb('SUBSCRIBED'); return this; },
          send(event) { messages.push(event.payload); for (const other of [...channels]) if (other !== this && other.active && other.name === this.name) other.receive({ payload: event.payload }); return Promise.resolve('ok'); } };
        channels.push(ch); return ch;
      }, removeChannel(ch) { ch.active = false; this.removed.push(ch); return Promise.resolve('ok'); }, removeAllChannels() { this.removed.push('all'); return Promise.resolve(); }
    };
  }
  const hostWin = win(), displayWin = win(), hostClient = client(), displayClient = client(), snapshots = [];
  const hostApi = attachHost({ window: hostWin, game, getRoom: () => room, now: () => clock, getClient: () => Promise.resolve(hostClient),
    ...(custom ? { getActions: () => room.state.g.phase === 'spin' ? ['spin', 'invented', 'spin'] : ['show'], execute(action) { buttons[action].click(); } } : {}) });
  const display = createDisplay({ window: displayWin, game, now: () => clock, getClient: () => Promise.resolve(displayClient), onChange(state) { snapshots.push(state); } });
  function tick(ms = 500) { clock += ms; for (const timer of [...timers.values()]) timer.fn(); }
  function packet(message) { for (const ch of channels.filter(ch => ch.active && ch.name === 'seanie_stage_' + game + '_ABCDE')) ch.receive({ payload: message }); }
  return { hostApi, display, room, buttons, messages, channels, timers, clicks, snapshots, hostWin, tick, packet, clock: () => clock,
    setHost(value) { isHost = value; }, fire(type) { for (const fn of [...(events.get(type) || [])]) fn({}); }, close() { hostApi.destroy(); display.destroy(); } };
}

test('laptop receives only canonical public control labels and can run a host-authorized quiz action', async () => {
  const h = harness({ custom: true }); h.buttons.spin.disabled = true; h.buttons.spin.hidden = true;
  h.display.connect('ABCDE'); await flush();
  assert.equal(h.display.state().hostOnline, true);
  assert.deepEqual(h.display.state().actions, [{ id: 'spin', label: 'Spin / show question' }]);
  assert.equal(h.display.act('spin'), true); assert.deepEqual(h.clicks, ['spin']);
  assert.equal(h.display.state().revision, 5); assert.equal(h.display.state().actions[0].id, 'show');
  assert.equal(h.messages.some(message => Object.prototype.hasOwnProperty.call(message, 'answer') || Object.prototype.hasOwnProperty.call(message, 'g')), false, 'only control metadata is sent');
  h.close(); assert.equal(h.timers.size, 0);
});

test('generic actions do not expose hidden, disabled, private or arbitrary DOM buttons', () => {
  const h = harness();
  assert.deepEqual(publicActions('quiz', h.room, h.hostWin.document).map(x => x.id), ['spin', 'show']);
  assert.deepEqual(publicActions('quiz', h.room, h.hostWin.document, () => ['gotIt', '.opt', 'spin', '<script>']).map(x => x.id), ['spin']);
  h.close();
});

test('replayed request nonces execute once, while stale versions, phases and unavailable actions are rejected', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush(); h.display.act('spin');
  const request = h.messages.find(m => m.t === 'act'); h.packet(request); assert.deepEqual(h.clicks, ['spin']);
  const base = { ...request, nonce: 'another_action' };
  h.tick(600);
  h.packet({ ...base, version: 4, phase: 'game:question', action: 'show' });
  h.packet({ ...base, nonce: 'wrong_phase', version: 5, phase: 'game:spin', action: 'show' });
  h.packet({ ...base, nonce: 'private_choice', version: 5, phase: 'game:question', action: 'gotIt' });
  assert.deepEqual(h.clicks, ['spin']);
  assert.ok(h.messages.some(m => m.t === 'ack' && m.ok === false));
  h.packet({ ...base, nonce: 'fresh_action', version: 5, phase: 'game:question', action: 'show' });
  assert.deepEqual(h.clicks, ['spin', 'show']); h.close();
});

test('losing host authority rejects commands and removes the host subscription', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush();
  h.setHost(false); h.display.act('spin'); assert.equal(h.clicks.length, 0);
  h.tick(); await flush(); assert.equal(h.channels.filter(ch => ch.active).length, 1, 'only the read-only laptop remains');
  h.tick(8000); assert.equal(h.display.state().hostOnline, false); assert.deepEqual(h.display.state().actions, []);
  h.close();
});

test('room switches and late old-channel messages cannot affect the current show', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush();
  const old = h.channels.find(ch => ch.name.endsWith('ABCDE') && ch.active);
  h.display.connect('FGHJK'); await flush();
  old.receive({ payload: { t: 'state', game: 'quiz', code: 'ABCDE', version: 99, phase: 'game:spin', actions: [{ id: 'spin' }] } });
  assert.equal(h.display.state().code, 'FGHJK'); assert.equal(h.display.state().hostOnline, false); assert.equal(h.display.act('spin'), false);
  h.close();
});

test('leaving a host page closes its channel and does not reconnect until pageshow', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush(); const before = h.channels.length;
  h.fire('pagehide'); h.tick(2000); await flush(); assert.equal(h.channels.length, before);
  h.fire('pageshow'); await flush(); assert.equal(h.channels.length, before + 1);
  h.close();
});

test('a laptop without a host reply offers no active control and times out an unacknowledged request', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush();
  h.hostApi.destroy();
  assert.equal(h.display.act('spin'), true); assert.equal(h.display.state().pending, true);
  h.tick(7001); assert.equal(h.display.state().pending, false); assert.match(h.display.state().message, /No reply/);
  assert.equal(h.display.state().hostOnline, false); h.close();
});


test('a newly available action is not blocked by the previous phase debounce', async () => {
  const h = harness({ custom: true }); h.display.connect('ABCDE'); await flush();
  assert.equal(h.display.act('spin'), true); assert.equal(h.display.state().actions[0].id, 'show');
  assert.equal(h.display.act('show'), true); assert.deepEqual(h.clicks, ['spin', 'show']);
  h.close();
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'qs-common.js'), 'utf8');
function harness({ loaded = true, local = false } = {}) {
  const timers = new Map(), channels = [], clients = [], scripts = [], handlers = {};
  let serial = 0, now = 100;
  const sdk = { createClient(url, key, options) {
    assert.equal(options.auth.persistSession, false);
    const client = { removed: 0, disconnected: 0, stopped: 0,
      removeAllChannels() { this.removed++; }, realtime: { disconnect() { client.disconnected++; } }, auth: { stopAutoRefresh() { client.stopped++; } },
      channel(name) { const channel = { name, sent: [], on(_, __, cb) { this.receive = cb; return this; }, subscribe(cb) { this.status = cb; }, send(message) { this.sent.push(message); return Promise.resolve('ok'); } }; channels.push(channel); return channel; }
    }; clients.push(client); return client;
  } };
  const window = { HB_ONLINE: { url: 'https://service.test', key: 'public' }, ...(loaded ? { supabase: sdk } : {}), addEventListener(type, cb) { handlers[type] = cb; }, removeEventListener(type, cb) { if (handlers[type] === cb) delete handlers[type]; } };
  const ctx = { window, location: { search: local ? '?local=1' : '' }, Date: { now: () => now }, console,
    document: { currentScript: { src: 'https://game.test/quizshow/qs-common.js?v=1' }, createElement() { return {}; }, head: { appendChild(s) { scripts.push(s); } } },
    setTimeout(cb, ms) { timers.set(++serial, { cb, ms }); return serial; }, clearTimeout(id) { timers.delete(id); }
  };
  vm.createContext(ctx); vm.runInContext(source, ctx);
  function fire(ms) { for (const [id, timer] of [...timers]) if (timer.ms === ms) { timers.delete(id); timer.cb(); } }
  return { ctx, window, sdk, channels, clients, scripts, timers, handlers, fire, time(n) { now += n; } };
}
test('blocked SDK loading fails within a deadline and can be retried from the same origin', () => {
  const h = harness({ loaded: false }), states = [];
  const net = new h.ctx.QS.Net('ABCD', () => {}, (state, reason) => states.push({ state, reason }));
  assert.equal(new URL(h.scripts[0].src).origin, 'https://game.test');
  assert.equal(new URL(h.scripts[0].src).pathname, '/games/dessie/vendor/supabase-2.45.4.min.js');
  h.fire(10000); assert.equal(states.at(-1).state, 'error'); assert.equal(states.at(-1).reason, 'load_timeout');
  net.retry(); assert.equal(h.scripts.length, 2);
  h.window.supabase = h.sdk; h.scripts[0].onload(); assert.equal(h.channels.length, 0, 'late cancelled script cannot start a client');
  h.scripts[1].onload(); h.channels[0].status('SUBSCRIBED'); assert.equal(net.ok, true);
  net.destroy(); assert.equal(h.timers.size, 0);
});
test('a silent websocket subscription times out; disconnect statuses reset readiness and recovery flushes only fresh commands', () => {
  const h = harness(), states = [], net = new h.ctx.QS.Net('ABCD', () => {}, (state, reason) => states.push({ state, reason }));
  h.fire(12000); assert.equal(states.at(-1).reason, 'connection_timeout'); assert.equal(net.ok, false);
  h.channels[0].status('SUBSCRIBED'); assert.equal(net.ok, true);
  for (const failure of ['CHANNEL_ERROR', 'TIMED_OUT', 'CLOSED']) {
    h.channels[0].status(failure); assert.equal(net.ok, false); assert.deepEqual(states.at(-1), { state: 'error', reason: failure });
    h.channels[0].status('SUBSCRIBED'); assert.equal(net.ok, true);
  }
  h.channels[0].status('CHANNEL_ERROR'); net.send({ k: 'ans', seq: 1 }); h.time(11000); net.send({ k: 'join', id: 'p1' }); h.channels[0].status('SUBSCRIBED');
  assert.deepEqual(h.channels[0].sent.map(x => x.payload.k), ['join']); net.destroy();
});
test('retry and destroy fence stale channel callbacks and release transport resources', () => {
  const h = harness(), received = [], states = [], net = new h.ctx.QS.Net('ABCD', x => received.push(x), x => states.push(x));
  const old = h.channels[0]; net.retry(); assert.equal(h.clients[0].removed, 1); assert.equal(h.clients[0].disconnected, 1);
  old.status('SUBSCRIBED'); old.receive({ payload: { k: 'st' } }); assert.equal(net.ok, false); assert.equal(received.length, 0);
  const current = h.channels[1]; current.status('SUBSCRIBED'); current.receive({ payload: { k: 'hi' } }); assert.equal(received.length, 1);
  net.destroy(); current.status('SUBSCRIBED'); current.receive({ payload: { k: 'st' } });
  assert.equal(net.ok, false); assert.equal(received.length, 1); assert.equal(h.clients[1].removed, 1); assert.equal(h.timers.size, 0); assert.equal(h.handlers.online, undefined);
});
test('outages keep a bounded queue and reconnect sends the latest room state and join request', () => {
  const h = harness(), net = new h.ctx.QS.Net('ABCD', () => {});
  for (let i = 0; i < 500; i++) { net.send({ k: 'st', s: { n: i } }); net.send({ k: 'join', id: 'p1', name: String(i) }); net.send({ k: 'hi', id: 'p1' }); }
  assert.equal(net.q.length, 3); h.channels[0].status('SUBSCRIBED');
  assert.equal(h.channels[0].sent.length, 3); assert.equal(h.channels[0].sent[0].payload.s.n, 499); assert.equal(h.channels[0].sent[1].payload.name, '499');
  net.destroy();
});

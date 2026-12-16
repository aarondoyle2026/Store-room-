const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, 'play.js'), 'utf8');

// Run the actual phone controller while delaying or dropping network messages.
function phone({ hash = '', saved = {} } = {}) {
  const elements = {}, documentEvents = {}, windowEvents = {}, timers = new Map(), connections = [], cameraEvents = [];
  let now = 100000, serial = 0;
  function element(id) {
    let html = '';
    const el = { id, value: '', textContent: '', style: {}, classList: { add() {}, remove() {} }, ids: [],
      addEventListener(type, fn) { this[type] = fn; }, focus() { this.focused = true; }, querySelectorAll() { return []; } };
    Object.defineProperty(el, 'innerHTML', {
      get() { return html; },
      set(value) {
        html = value;
        for (const child of el.ids) delete elements[child];
        el.ids = [];
        for (const match of value.matchAll(/<[^>]*\bid="([^"]+)"[^>]*>/g)) {
          const child = element(match[1]), initial = match[0].match(/\bvalue="([^"]*)"/);
          if (initial) child.value = initial[1];
          elements[child.id] = child; el.ids.push(child.id);
        }
      }
    });
    return el;
  }
  elements.app = element('app'); elements.status = element('status');
  const document = { hidden: false, getElementById(id) { return elements[id] || null; }, addEventListener(type, fn) { documentEvents[type] = fn; } };
  const me = { id: 'phone1', name: 'Niamh', ch: 'c1', code: 'ABCD', ...saved };
  function Net(code, receive, report) {
    this.code = code; this.receive = receive; this.status = report; this.sent = []; this.retries = 0; this.destroyed = 0;
    this.send = data => this.sent.push(data); this.retry = () => this.retries++; this.destroy = () => this.destroyed++;
    connections.push(this);
  }
  const location = { hash, search: '' };
  function timer(fn, ms, repeat) { timers.set(++serial, { fn, at: now + ms, repeat: repeat ? ms : 0 }); return serial; }
  const ctx = { document, location, navigator: {}, history: { replaceState(_, __, value) { location.hash = value.slice(value.indexOf('#')); } },
    QS: { Net, store(key, value) { return value === undefined ? me : value; }, uid() { return 'phone1'; }, injectCSS() {},
      esc(text) { return String(text == null ? '' : text).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c])); },
      CH: [{ id: 'c1', name: 'Róisín' }, { id: 'c2', name: 'Gloria' }], PCOL: ['blue', 'orange'], ACOL: ['blue', 'orange', 'green', 'yellow'], charSVG() { return '<svg></svg>'; } },
    Date: { now() { return now; } }, setInterval(fn, ms) { return timer(fn, ms, true); }, clearInterval(id) { timers.delete(id); },
    setTimeout(fn, ms) { return timer(fn, ms, false); }, clearTimeout(id) { timers.delete(id); },
    CustomEvent: class { constructor(type, options) { this.type = type; this.detail = options.detail; } },
    dispatchEvent(event) { if (event.type === "buzzer:state") cameraEvents.push(event.detail); },
    addEventListener(type, fn) { windowEvents[type] = fn; }
  };
  ctx.window = ctx; vm.createContext(ctx); vm.runInContext(source, ctx);
  function advance(ms) {
    const end = now + ms;
    for (;;) {
      const due = [...timers.entries()].filter(([, value]) => value.at <= end).sort((a, b) => a[1].at - b[1].at)[0];
      if (!due) break;
      const [id, value] = due; now = value.at;
      if (value.repeat) value.at += value.repeat; else timers.delete(id);
      value.fn();
    }
    now = end;
  }
  function state(code = 'ABCD', includeMe = true) {
    return { k: 'st', s: { code, ph: 'lobby', len: 'std', ri: -1, cap: 'phone1', players: includeMe ? [{ id: 'phone1', name: 'Niamh', ch: 'c1', col: 'blue', score: 0 }] : [] } };
  }
  return { elements, connections, cameraEvents, windowEvents, documentEvents, document, timers, ctx, advance, state,
    current() { return connections.at(-1); }, join() { elements.go.onclick(); }, joins(connection = connections.at(-1)) { return connection.sent.filter(m => m.k === 'join'); } };
}

test('a lost join is retried without receiving studio state, then stops after acknowledgement', () => {
  const h = phone(), net = h.current(); net.status('SUBSCRIBED'); h.join();
  assert.equal(h.joins().length, 1);
  h.advance(3000); assert.equal(h.joins().length, 2);
  net.receive(h.state());
  assert.match(h.elements.app.innerHTML, /You're in!/);
  h.advance(20000);
  assert.equal(h.joins().length, 2, 'acknowledged players are not joined again every tick');
  h.elements.start.onclick();
  assert.equal(net.sent.at(-1).cmd, 'start');
});

test('a stalled subscription ends the joining screen and offers retry or editable details', () => {
  const h = phone(); h.join();
  h.advance(13000);
  assert.match(h.elements.app.innerHTML, /Couldn't join yet/);
  assert.ok(h.elements['join-retry']); assert.ok(h.elements['join-details']);
  assert.equal(h.joins().length, 0, 'disconnected timers must not queue repeated joins');
  h.elements['join-details'].onclick();
  assert.equal(h.elements.code.value, 'ABCD'); assert.equal(h.elements.name.value, 'Niamh');
  assert.match(h.elements.app.innerHTML, /Join the game/);
});

test('retry establishes a fresh subscription and sends a fresh join with the saved details', () => {
  const h = phone(); h.join(); h.advance(13000);
  const net = h.current(); h.elements['join-retry'].onclick();
  assert.equal(net.retries, 1); assert.match(h.elements.app.innerHTML, /Joining…/);
  net.status('SUBSCRIBED');
  assert.equal(h.joins().length, 1); assert.equal(h.joins()[0].name, 'Niamh'); assert.equal(h.joins()[0].ch, 'c1');
  net.receive(h.state()); assert.match(h.elements.app.innerHTML, /You're in!/);
});

test('real subscription recovery can complete a timed out join without leaving the user trapped', () => {
  const h = phone(); h.join(); h.current().status('TIMED_OUT'); h.advance(13000);
  assert.match(h.elements.app.innerHTML, /Couldn't join yet/);
  h.current().status('SUBSCRIBED');
  assert.equal(h.joins().length, 1); assert.match(h.elements.app.innerHTML, /Joining…/);
  h.current().receive(h.state()); assert.match(h.elements.app.innerHTML, /You're in!/);
});

test('an acknowledged phone requests state and rejoins once when its connection recovers', () => {
  const h = phone({ hash: '#ABCD' }), net = h.current(); net.status('SUBSCRIBED'); net.receive(h.state());
  assert.equal(h.joins().length, 1);
  net.status('error'); h.advance(5000);
  assert.match(h.elements.status.textContent, /Connection interrupted/);
  assert.equal(h.joins().length, 1);
  net.status('SUBSCRIBED');
  assert.equal(net.sent.at(-2).k, 'hi'); assert.equal(net.sent.at(-1).k, 'join');
  h.advance(20000); assert.equal(h.joins().length, 2);
});

test('changing rooms destroys the previous connection and fences its late state and status', () => {
  const h = phone(), old = h.current();
  old.receive({ k: 'st', s: { code: 'ABCD', ph: 'lobby', players: [{ id: 'someone-else', ch: 'c2' }] } });
  assert.match(h.elements.grid.innerHTML, /disabled/);
  h.elements.code.value = 'WXYZ'; h.elements.code.oninput();
  assert.equal(old.destroyed, 1);
  assert.doesNotMatch(h.elements.grid.innerHTML, /disabled/, 'the old room must not block characters in another room');
  const current = h.current(); assert.equal(current.code, 'WXYZ');
  old.status('SUBSCRIBED'); old.status('error'); old.receive(h.state('WXYZ'));
  assert.equal(current.sent.length, 0); assert.equal(h.ctx.QSP.state(), null); assert.equal(h.elements.status.textContent, 'Connecting…');
  current.status('SUBSCRIBED'); h.join();
  assert.equal(h.joins(old).length, 0); assert.equal(h.joins(current).length, 1);
  current.receive(h.state('WXYZ')); assert.match(h.elements.app.innerHTML, /You're in!/);
});

test('leaving the page destroys the connection and timers; a restored page reconnects once', () => {
  const h = phone({ hash: '#ABCD' }), old = h.current(); old.status('SUBSCRIBED');
  h.windowEvents.pagehide();
  assert.equal(old.destroyed, 1); assert.equal(h.timers.size, 0);
  const sent = old.sent.length; old.status('SUBSCRIBED'); old.receive(h.state()); h.advance(20000);
  assert.equal(old.sent.length, sent); assert.equal(h.ctx.QSP.state(), null);
  h.windowEvents.pageshow();
  assert.equal(h.connections.length, 2); h.current().status('SUBSCRIBED');
  assert.equal(h.joins().length, 1); assert.equal(h.timers.size, 1);
});


test('camera UI is enabled only after a player acknowledgement and closes while editing or leaving', () => {
  const h = phone({ hash: '#ABCD' });
  assert.equal(h.cameraEvents.at(-1).joined, false);
  h.current().status('SUBSCRIBED'); h.current().receive(h.state());
  assert.equal(h.cameraEvents.at(-1).joined, true); assert.equal(h.cameraEvents.at(-1).code, 'ABCD');
  assert.equal(h.ctx.QSP.cameraInfo().id, 'phone1');
  h.elements.edit.onclick(); assert.equal(h.cameraEvents.at(-1).joined, false); assert.equal(h.cameraEvents.at(-1).editing, true);
  h.windowEvents.pagehide(); assert.equal(h.cameraEvents.at(-1).joined, false);
});

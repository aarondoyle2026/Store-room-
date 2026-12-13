const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const laptop = require('./laptop');
const watch = require('./watch');

test('location codes are bounded and iframe bridges reject foreign origins, frames and invalid codes', () => {
  assert.equal(laptop.code(' a-bc1DE '), 'ABCD');
  const frame = { contentWindow: {} }, event = { origin: 'https://example.test', source: frame.contentWindow, data: { type: 'dessie:buzzer:studio', code: 'ABCD' } };
  assert.equal(laptop.bridge(event, frame, event.origin), true);
  assert.equal(laptop.bridge({ ...event, origin: 'https://other.test' }, frame, event.origin), false);
  assert.equal(laptop.bridge({ ...event, source: {} }, frame, event.origin), false);
  assert.equal(laptop.bridge({ ...event, data: { ...event.data, code: 'ABCDE' } }, frame, event.origin), false);
  assert.equal(laptop.bridge({ ...event, data: { ...event.data, type: 'dessie:buzzer:watch' } }, frame, event.origin), false);
  assert.equal(laptop.bridge({ ...event, data: { type: 'dessie:buzzer:watch', code: 'ABCD' } }, frame, event.origin, 'dessie:buzzer:watch'), true);
});

test('watch projection never reads unrevealed answers or hidden question state', () => {
  const hidden = { ph: 'lobby', players: [] };
  Object.defineProperty(hidden, 'q', { get() { throw Error('Hidden question read'); } });
  Object.defineProperty(hidden, 'right', { get() { throw Error('Hidden answer read'); } });
  assert.equal(watch.project(hidden).question, null);
  const question = { text: 'Public question', opts: ['A', 'B', 'C', 'D'], cat: 'Public category', seq: 4, dur: 10000, startedAt: 12345 };
  Object.defineProperty(question, 'right', { get() { throw Error('Private answer read'); } });
  const playing = { ph: 'q', q: question, players: [{ name: 'Public name', score: 200, hand: ['PRIVATE_HAND'], role: 'PRIVATE_ROLE' }] };
  Object.defineProperty(playing, 'right', { get() { throw Error('Unrevealed answer read'); } });
  const view = watch.project(playing);
  assert.equal(view.question.text, 'Public question');
  assert.equal(view.question.startedAt, 12345);
  assert.equal(view.right, null);
  assert.equal(JSON.stringify(view).includes('PRIVATE_'), false);
  const revealed = watch.project({ ph: 'rev', q: question, right: 2 });
  assert.equal(revealed.right, 2);
});

test('public watch views clamp payloads and tolerate missing player/category entries', () => {
  const view = watch.project({ ph: 'unknown', code: 'ABCDEFG', msg: 'x'.repeat(3000), players: [null, { name: '<img src=x>', score: NaN }], pickOpts: [null] });
  assert.equal(view.phase, 'lobby'); assert.equal(view.msg.length, 2000); assert.equal(view.code, 'ABCD');
  assert.equal(view.players[1].score, 0); assert.equal(view.players[1].name, '<img src=x>');
});

function node() {
  let value = '';
  return { children: [], style: {}, hidden: false, className: '',
    set textContent(text) { value = String(text); this.children = []; }, get textContent() { return value; },
    appendChild(child) { this.children.push(child); },
    set innerHTML(_) { throw Error('Public state must not enter innerHTML'); }
  };
}
function watcher() {
  const elements = {}, commands = [], hostCalls = [], intervals = new Map(), handlers = {}, net = {}, parentMessages = [];
  let seq = 0;
  const win = { document: { getElementById(id) { return elements[id] ||= node(); }, createElement() { return node(); } }, location: { hash: '#ABCD', origin: 'https://example.test' },
    parent: { postMessage(message, origin) { parentMessages.push({ message, origin }); } },
    DessieHost: { setGame() {}, setSpeaker() {}, stop() { hostCalls.push('stop'); }, say(text, opts) { hostCalls.push({ text, key: opts.key }); } },
    QS: { Net: function (code, receive, status) { assert.equal(code, 'ABCD'); this.send = data => commands.push(data); net.receive = receive; net.status = status; this.bc = { close() { commands.push('closed'); } }; } },
    setInterval(fn, ms) { intervals.set(++seq, { fn, ms }); return seq; }, clearInterval(id) { intervals.delete(id); }, addEventListener(type, fn) { handlers[type] = fn; }
  };
  watch.mount(win); net.status('SUBSCRIBED');
  return { win, elements, commands, hostCalls, intervals, handlers, net, parentMessages };
}

test('a joined location requests public state without becoming a player or game authority', () => {
  const h = watcher();
  h.net.receive({ k: 'st', s: { code: 'WRNG', ph: 'lobby', players: [] } });
  assert.equal(h.parentMessages.length, 0);
  h.net.receive({ k: 'st', s: { code: 'ABCD', ph: 'q', q: { text: 'What is it?', opts: ['A', 'B', 'C', 'D'] }, players: [{ id: 'p1', name: '<script>private?</script>', score: 100 }] } });
  assert.equal(h.elements['watch-title'].textContent, 'What is it?');
  assert.equal(h.elements['watch-options'].children.length, 4);
  assert.equal(h.elements['watch-scores'].children[0].children[0].textContent, '<script>private?</script>');
  for (const interval of h.intervals.values()) interval.fn();
  assert.equal(h.commands.every(command => command.k === 'hi'), true);
  assert.equal(h.parentMessages[0].origin, 'https://example.test');
  assert.deepEqual(h.parentMessages[0].message, { type: 'dessie:buzzer:watch', code: 'ABCD', phase: 'q' });
  h.handlers.pagehide(); assert.equal(h.intervals.size, 0); assert.equal(h.commands.at(-1), 'closed');
  const before = h.hostCalls.length;
  h.net.receive({ k: 'st', s: { code: 'ABCD', ph: 'q', speech: { key: 'late', text: 'Late speech' } } });
  assert.equal(h.hostCalls.length, before);
});

test('the same public speech sequence plays once through regular state and score updates', () => {
  const h = watcher(), state = { code: 'ABCD', ph: 'lobby', players: [], msg: 'Hello, Aaron!', speech: { key: 'first', text: 'Hello, Aaron!' } };
  h.net.receive({ k: 'st', s: state }); h.net.receive({ k: 'st', s: { ...state, players: [{ name: 'Aaron', score: 50 }] } });
  assert.equal(h.hostCalls.filter(x => typeof x === 'object').length, 1);
  h.net.receive({ k: 'st', s: { ...state, speech: { key: 'second', text: 'Fair play!' } } });
  assert.deepEqual(h.hostCalls.filter(x => typeof x === 'object').map(x => x.text), ['Hello, Aaron!', 'Fair play!']);
});

test('the studio public payload exposes timers and speech without unrevealed correct answers', () => {
  const src = fs.readFileSync(path.join(__dirname, 'tv.js'), 'utf8');
  const block = src.slice(src.indexOf('  function pub()'), src.indexOf('  function bcast()'));
  const S = { code: 'ABCD', ph: 'q', players: [{ id: 'p1', name: 'Aaron', ch: 'wizard', col: 'red', score: 2 }], q: { text: 'Question', opts: ['A', 'B', 'C', 'D'], t0: 1234, dur: 10000 }, speech: { key: 'one', text: 'Public commentary', mood: 'laugh' }, ans: { p1: { a: 2 } } };
  Object.defineProperty(S.q, 'right', { get() { throw Error('Unrevealed correct answer read'); } });
  const ctx = { S, rt: () => 'build', cap: () => 'p1', RNAME: {} }; vm.createContext(ctx); vm.runInContext(block, ctx);
  const view = ctx.pub();
  assert.equal(view.right, null); assert.equal(view.q.startedAt, 1234); assert.equal(view.speech.key, 'one');
  assert.equal(view.players[0].ans, true); assert.equal(view.players[0].a, undefined);
});

const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const slugs = ['thirty', 'forehead', 'quiz', 'harbour', 'shower', 'spoofer'];
const html = slug => fs.readFileSync(path.join(__dirname, '..', slug + '.html'), 'utf8');
function adapter(source) {
  return source.slice(source.indexOf('/* ---------- shared live video ---------- */'), source.indexOf('window.Online='));
}

test('phone player pages load no camera resources and retain no capture implementation', () => {
  for (const slug of slugs) {
    const source = html(slug);
    assert.doesNotMatch(source, /(?:src|href)="dessie\/camera\.(?:js|css)/, slug + ' uses laptop cameras');
    assert.equal(source.includes('navigator.mediaDevices.getUserMedia'), false, slug + ' never requests phone media');
  }
});

test('player controls cannot start a call even when a camera engine is available', () => {
  for (const slug of slugs) {
    const context = {
      window: { DessieCamera: { create() { throw Error('Phone requested a camera call'); } } },
      sb() { throw Error('Phone controls opened camera signalling'); }
    };
    vm.createContext(context); vm.runInContext(adapter(html(slug)), context);
    assert.equal(context.videoButtonHTML(), '', slug + ' renders no phone camera button');
    assert.doesNotThrow(() => context.wireVideoButton({ code: 'ABCDE' }, () => 'Player'));
  }
});

test('room controls remain compatible without a camera SDK on the phone', () => {
  for (const slug of slugs) {
    const context = { window: {} };
    vm.createContext(context); vm.runInContext(adapter(html(slug)), context);
    assert.equal(context.videoButtonHTML(), '');
    assert.doesNotThrow(() => context.wireVideoButton({ code: 'ABCDE' }, () => 'Player'));
  }
});

test('leaving a phone room clears its state without needing a camera SDK', () => {
  for (const slug of slugs) {
    const source = html(slug), match = source.match(/Room\.prototype\.leave=function\(\)\{[\s\S]*?\};/);
    assert.ok(match, slug);
    function Room() { this.code = 'ABCDE'; this.state = {}; this.ver = 4; }
    const context = { Room, SB: null, lsSet() {} };
    vm.createContext(context); vm.runInContext(adapter(source) + match[0], context);
    const room = new Room(); room.leave();
    assert.equal(room.code, null); assert.equal(room.state, null); assert.equal(room.ver, 0);
  }
  const source = html('harbour'), block = source.match(/function leaveRoom\(\)\{[\s\S]*?\n\}/);
  let stopped = 0;
  const context = { window: { Online: {} }, Online: { Video: { on: false, pending: true, stop() { stopped++; } } },
    chan: null, SB: null, G: null, store: { set() {} }, history: { replaceState() {} }, location: { pathname: '/games/harbour.html' }, renderSetup() {} };
  vm.createContext(context); vm.runInContext(block[0], context); context.leaveRoom();
  assert.equal(stopped, 1, 'Harbour custom room cleanup also cancels pending capture');
});

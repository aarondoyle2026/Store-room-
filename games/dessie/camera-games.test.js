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

test('all six games load the shared camera client before the online layer', () => {
  for (const slug of slugs) {
    const source = html(slug);
    assert.match(source.slice(0, source.indexOf('</head>')), /href="dessie\/camera\.css\?/);
    assert.ok(source.indexOf('src="dessie/camera.js?') < source.indexOf('/* ===== Games Press online layer'));
    assert.equal(source.includes('navigator.mediaDevices.getUserMedia'), false, slug + ' delegates permission handling');
    assert.equal(source.includes('/* ---------- live video ---------- */'), false, slug + ' has no stale duplicate camera implementation');
  }
});

test('each adapter reuses its room client and delegates camera controls without starting capture', async () => {
  for (const slug of slugs) {
    const calls = [], client = {}, room = { code: 'ABCDE' }, getName = () => 'Player';
    const video = {
      videoButtonHTML() { calls.push('html'); return '<button>Join cameras</button>'; },
      wireVideoButton(...args) { calls.push(args); }
    };
    let options;
    const context = {
      window: { DessieCamera: { create(value) { options = value; return video; } } },
      CFG: { url: 'https://example.test', key: 'public' }, myId: 'player', SB: client,
      sb: async () => calls.push('client'), toast() {}
    };
    vm.createContext(context); vm.runInContext(adapter(html(slug)), context);
    assert.equal(options.channelPrefix, 'vid_');
    assert.equal(options.myId, 'player');
    assert.equal(await options.getClient(), client);
    assert.equal(context.videoButtonHTML(), '<button>Join cameras</button>');
    context.wireVideoButton(room, getName);
    assert.deepEqual(calls, ['client', 'html', [room, getName]]);
    assert.equal(Object.keys(video).includes('start'), false, 'adapter never needs automatic capture');
  }
});

test('a failed optional camera script does not prevent game controls from loading', () => {
  for (const slug of slugs) {
    const context = { window: {} };
    vm.createContext(context); vm.runInContext(adapter(html(slug)), context);
    assert.equal(context.videoButtonHTML(), '');
    assert.doesNotThrow(() => context.wireVideoButton({ code: 'ABCDE' }, () => 'Player'));
  }
});

test('leaving a room cancels capture even while camera permission is still pending', () => {
  for (const slug of slugs) {
    const source = html(slug), match = source.match(/Room\.prototype\.leave=function\(\)\{[\s\S]*?\};/);
    assert.ok(match, slug);
    let stopped = 0;
    function Room() { this.code = 'ABCDE'; this.state = {}; this.ver = 4; }
    const context = { Room, SB: null, lsSet() {}, Video: { on: false, pending: true, stop() { stopped++; } } };
    vm.createContext(context); vm.runInContext(match[0], context);
    const room = new Room(); room.leave();
    assert.equal(stopped, 1, slug);
    assert.equal(room.code, null);
  }
  const source = html('harbour'), block = source.match(/function leaveRoom\(\)\{[\s\S]*?\n\}/);
  let stopped = 0;
  const context = { window: { Online: {} }, Online: { Video: { on: false, pending: true, stop() { stopped++; } } },
    chan: null, SB: null, G: null, store: { set() {} }, history: { replaceState() {} }, location: { pathname: '/games/harbour.html' }, renderSetup() {} };
  vm.createContext(context); vm.runInContext(block[0], context); context.leaveRoom();
  assert.equal(stopped, 1, 'Harbour custom room cleanup also cancels pending capture');
});

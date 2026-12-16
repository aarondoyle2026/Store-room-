const test = require('node:test');
const assert = require('node:assert/strict');
const project = require('./thirty');
const boards = require('./boards');
function forbidden(object, fields) {
  for (const field of fields) Object.defineProperty(object, field, { enumerable: true, get() { throw Error('Private field read: ' + field); } });
  return object;
}
function state(goal = 36) {
  return { phase: 'game', g: forbidden({
    cfg: { goal, special: true, die: true, time: 30 }, turn: 1, roll: 2, dessieStarted: 10,
    teams: [forbidden({ name: 'Red', pos: 3, color: '#e4776b', char: 'princess', turns: 2 }, ['players', 'got', 'clean']), { name: 'Blue', pos: 0, color: '#5ba3d9', char: 'knight', turns: 1 }],
    specials: { 4: 'double', 8: 'lightning', 12: 'free' },
    live: forbidden({ stage: 'live', ends: 90000, time: 30 }, ['card', 'picks', 'desc', 'dname'])
  }, ['used', 'log', 'hist', 'pstats']) };
}
test('laptop board exposes real public positions, roll, characters and special squares without reading word cards', () => {
  const view = project(state());
  assert.equal(view.board.goal, 36); assert.equal(view.board.turn, 1); assert.equal(view.board.die, 2);
  assert.deepEqual(view.board.teams, [
    { name: 'Red', position: 3, color: '#e4776b', character: 'princess', effect: null },
    { name: 'Blue', position: 0, color: '#5ba3d9', character: 'knight', effect: null }
  ]);
  assert.deepEqual(view.board.specials, [{ position: 4, type: 'double' }, { position: 8, type: 'lightning' }, { position: 12, type: 'free' }]);
  assert.equal(view.board.winner, null); assert.equal(view.timed, true);
});
test('all supported board lengths preserve serpentine adjacency from GO through END', () => {
  for (const goal of [24, 36, 48, 60]) {
    const board = boards.layout(goal), points = Array.from({ length: goal + 1 }, (_, square) => board.point(square));
    assert.equal(new Set(points.map(point => point.x + ',' + point.y)).size, goal + 1);
    for (let square = 1; square <= goal; square++) {
      assert.equal(Math.abs(points[square].x - points[square - 1].x) + Math.abs(points[square].y - points[square - 1].y), 100);
      assert.ok(points[square].x > 0 && points[square].x < board.width);
      assert.ok(points[square].y > 0 && points[square].y < board.height);
    }
  }
});
test('specials-off and dice-off settings remove their game effects; finish positions clamp and identify a winner', () => {
  const raw = state(24); raw.g.cfg.special = false; raw.g.cfg.die = false; raw.g.teams[0].pos = 30; raw.g.teams[0].effect = 'double'; raw.g.over = true;
  const view = project(raw);
  assert.deepEqual(view.board.specials, []); assert.equal(view.board.diceEnabled, false);
  assert.equal(view.board.teams[0].position, 24); assert.equal(view.board.teams[0].effect, null); assert.equal(view.board.winner, 0); assert.equal(view.phase, 'winner');
});
test('historical room data gets the original special pattern and malformed cosmetics are safely bounded', () => {
  const raw = state(60); delete raw.g.specials; raw.g.roll = 999; raw.g.teams[0].color = 'url(javascript:bad)'; raw.g.teams[0].char = '<img src=x>'; raw.g.teams[1].pos = -100;
  const view = project(raw);
  assert.deepEqual(view.board.specials.map(square => square.position), [4, 11, 18, 25, 32, 39, 46, 53]);
  assert.equal(view.board.teams[0].color, '#e4776b'); assert.equal(view.board.teams[0].character, 'princess'); assert.equal(view.board.teams[1].position, 0); assert.equal(view.board.die, null);
  assert.ok(!JSON.stringify(view).includes('javascript'));
});
function document() {
  const doc = { createElement: tag => node(tag), createElementNS: (_, tag) => node(tag) };
  function node(tag) {
    return { tagName: tag, children: [], attrs: {}, className: '', textContent: '', style: { setProperty(name, value) { this[name] = value; } },
      appendChild(child) { this.children.push(child); return child; }, setAttribute(name, value) { this.attrs[name] = String(value); },
      set innerHTML(markup) { this.markup = markup; this.firstChild = node('svg'); }, get innerHTML() { return this.markup || ''; }
    };
  }
  return doc;
}
function all(node) { return [node, ...node.children.flatMap(all)]; }
test('rendered board has every real square and token position, and team names remain text rather than markup', () => {
  const raw = state(); raw.g.teams[0].name = '<img src=x onerror=alert(1)>';
  const root = boards.render(project(raw), document()), nodes = all(root);
  const tiles = nodes.filter(node => node.attrs['data-square'] !== undefined);
  assert.equal(tiles.length, 37); assert.deepEqual(tiles.map(node => Number(node.attrs['data-square'])), Array.from({ length: 37 }, (_, i) => i));
  assert.deepEqual(nodes.filter(node => node.attrs['data-team'] !== undefined).map(node => [node.attrs['data-team'], node.attrs['data-position']]).sort((a,b) => Number(a[0])-Number(b[0])), [['0', '3'], ['1', '0']]);
  assert.ok(nodes.some(node => node.textContent === raw.g.teams[0].name));
  assert.ok(nodes.filter(node => node.markup).every(node => !node.markup.includes('onerror')));
  assert.equal(boards.render({ board: { kind: 'private' } }, document()), null);
});

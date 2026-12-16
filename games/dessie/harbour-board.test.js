const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const project = require('./harbour');
const boards = require('./harbour-board');

function forbidden(object, fields) {
  for (const field of fields) Object.defineProperty(object, field, { get() { throw Error('Read private field: ' + field); } });
  return object;
}
function state(phase = 'roll') {
  const players = [
    forbidden({ name: 'Mara', color: '#e4776b', cash: 1200, pos: 8, out: false }, ['hand', 'cards', 'privateCards']),
    forbidden({ name: 'Theo', color: '#5ba3d9', cash: 950, pos: 31, out: true }, ['hand', 'cards', 'privateCards'])
  ];
  return forbidden({ phase, over: phase === 'over', players, turn: 0, dice: [2, 6], rollSeq: 3,
    own: { 1: forbidden({ o: 0, h: 3, m: false }, ['trade', 'offer']), 21: { o: 1, h: 0, m: true } }, msg: 'Mara landed on Shenick Island.'
  }, ['offer', 'tradeOffer', 'card', 'chance', 'tide', 'town', 'tideDeck', 'townDeck', 'deck', 'log', 'debt']);
}

test('every Harbour phase projects public positions, ownership and dice without reading cards, offers or decks', () => {
  for (const phase of ['lobby', 'roll', 'buy', 'debt', 'end', 'over']) {
    const view = project(state(phase));
    assert.equal(view.board.kind, 'harbour'); assert.equal(view.board.spaces.length, 32);
    assert.deepEqual(view.board.players, [{ name: 'Mara', color: '#e4776b', position: 8, out: false }, { name: 'Theo', color: '#5ba3d9', position: 31, out: true }]);
    assert.deepEqual(view.board.dice, [2, 6]); assert.equal(view.board.turn, 0); assert.equal(view.board.msg, 'Mara landed on Shenick Island.');
    assert.deepEqual(view.board.spaces[1], { index: 1, name: 'Martello Tower', label: 'Martello Tower', type: 'prop', color: '#8a5a3c', price: 60, owner: 0, houses: 3, mortgaged: false });
    assert.equal(view.board.spaces[21].owner, 1); assert.equal(view.board.spaces[21].mortgaged, true);
    assert.deepEqual(Object.keys(view.board).sort(), ['dice', 'kind', 'msg', 'players', 'spaces', 'turn']);
  }
});

test('the public spaces match the actual property game and preserve the original clockwise 9x9 layout', () => {
  const html = fs.readFileSync(path.join(__dirname, '../harbour.html'), 'utf8');
  const source = html.match(/const SQ=(\[[\s\S]*?\n\]);/)[1], original = vm.runInNewContext('(' + source + ')');
  const board = project(state()).board;
  assert.equal(original.length, 32);
  original.forEach((space, index) => {
    const actual = board.spaces[index]; assert.equal(actual.index, index); assert.equal(actual.type, space.t);
    assert.equal(actual.name, space.n); assert.equal(actual.label, space.s); assert.equal(actual.price, space.p || null);
  });
  assert.deepEqual(boards.position(0), { row: 9, column: 9 });
  assert.deepEqual(boards.position(8), { row: 9, column: 1 });
  assert.deepEqual(boards.position(16), { row: 1, column: 1 });
  assert.deepEqual(boards.position(24), { row: 1, column: 9 });
  const points = board.spaces.map(space => boards.position(space.index));
  assert.equal(new Set(points.map(point => point.row + ':' + point.column)).size, 32);
  for (let index = 0; index < 32; index++) {
    const point = points[index], next = points[(index + 1) % 32];
    assert.ok(point.row === 1 || point.row === 9 || point.column === 1 || point.column === 9);
    assert.equal(Math.abs(point.row - next.row) + Math.abs(point.column - next.column), 1);
  }
});

test('malformed public cosmetics, holdings and dice are bounded without inventing ownership', () => {
  const raw = { phase: 'roll', turn: 99, dice: [0, 100], msg: 'x'.repeat(1000), players: [{ name: 'One', color: 'url(javascript:bad)', cash: 1, pos: -5 }, { name: 'Two', pos: 400 }],
    own: { 0: { o: 0 }, 1: { o: 100, h: 40 }, 3: { o: 1, h: 40, m: true } } };
  const original = JSON.stringify(raw), board = project(raw).board;
  assert.equal(JSON.stringify(raw), original, 'projection leaves room state untouched');
  assert.equal(board.players[0].color, '#e4776b'); assert.equal(board.players[0].position, 0); assert.equal(board.players[1].position, 31);
  assert.equal(board.spaces[0].owner, null); assert.equal(board.spaces[1].owner, null); assert.equal(board.spaces[3].houses, 5);
  assert.equal(board.turn, -1); assert.deepEqual(board.dice, [null, null]); assert.equal(board.msg.length, 360);
  assert.equal(JSON.stringify(board).includes('javascript'), false);
});

function document() {
  function node(tag) {
    return { tagName: tag, children: [], attrs: {}, className: '', textContent: '',
      appendChild(child) { this.children.push(child); return child; }, setAttribute(name, value) { this.attrs[name] = String(value); },
      set innerHTML(_) { throw Error('Public board must use safe DOM construction'); } };
  }
  return { createElement: node, createElementNS: (_, tag) => node(tag) };
}
function nodes(node) { return [node, ...node.children.flatMap(nodes)]; }
test('rendering includes all properties, correct owner colors and token positions while names stay inert text', () => {
  const raw = state(); raw.players[0].name = '<img src=x onerror=alert(1)>'; raw.msg = '<script>alert(1)</script>';
  const view = project(raw), output = boards.render(view, document()), all = nodes(output);
  const cells = all.filter(node => node.attrs['data-space-index'] !== undefined);
  assert.equal(cells.length, 32); assert.deepEqual(cells.map(node => Number(node.attrs['data-space-index'])), Array.from({ length: 32 }, (_, index) => index));
  assert.deepEqual(cells[8].attrs['data-row'], '9'); assert.deepEqual(cells[8].attrs['data-column'], '1');
  const tokens = all.filter(node => node.attrs['data-player-index'] !== undefined);
  assert.deepEqual(tokens.map(node => [node.attrs['data-player-index'], node.attrs['data-position']]), [['0', '8'], ['1', '31']]);
  assert.match(tokens[0].attrs.class, /hb-stage-active/); assert.match(tokens[1].attrs.class, /hb-stage-out/);
  assert.equal(all.find(node => node.attrs['data-owner'] === '0').attrs.fill, '#e4776b');
  assert.ok(all.some(node => node.textContent === raw.msg)); assert.ok(all.some(node => node.textContent.startsWith(raw.players[0].name)));
  assert.equal(all.some(node => node.tagName === 'script' || node.tagName === 'img'), false);
  assert.equal(boards.render({ board: { kind: 'private' } }, document()), null);
});

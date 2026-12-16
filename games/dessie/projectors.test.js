const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');

const projectors = Object.fromEntries(['quiz', 'harbour', 'shower', 'spoofer'].map(slug => [slug, require('./' + slug)]));
const outputFields = ['cue', 'key', 'phase', 'players', 'summary', 'timed', 'title'];
function freeze(value) {
  if (value && typeof value === 'object') { Object.values(value).forEach(freeze); Object.freeze(value); }
  return value;
}
function contract(view) {
  assert.deepEqual(Object.keys(view).filter(key => !['endsAt', 'durationSeconds', 'question', 'answer', 'progress', 'review', 'prompt', 'cards', 'result', 'board'].includes(key)).sort(), outputFields);
  for (const key of ['phase', 'title', 'summary', 'key']) assert.equal(typeof view[key], 'string');
  assert.equal(typeof view.timed, 'boolean');
  assert.ok(['ready', 'turn', 'timeup', 'result', 'winner', 'lobby'].includes(view.cue));
  for (const player of view.players) {
    assert.deepEqual(Object.keys(player).sort(), ['name', 'score']);
    assert.equal(typeof player.name, 'string');
    assert.ok(player.score === null || (typeof player.score === 'number' && Number.isFinite(player.score)));
  }
}
function forbidden(object, fields) {
  for (const name of fields) Object.defineProperty(object, name, { get() { throw new Error('Private field was read: ' + name); } });
  return object;
}

test('all projectors provide the browser registration and a safe empty view', () => {
  for (const [slug, project] of Object.entries(projectors)) {
    contract(project(null));
    const ctx = vm.createContext({ window: {} });
    vm.runInContext(fs.readFileSync(path.join(__dirname, slug + '.js'), 'utf8'), ctx);
    assert.equal(typeof ctx.window.DessieAdapters[slug], 'function');
    contract(ctx.window.DessieAdapters[slug]({ phase: 'lobby' }));
  }
});

test('public session keys distinguish a rematch without looking at private data', () => {
  for (const [slug, project] of Object.entries(projectors)) {
    const state = { phase: slug === 'quiz' ? 'spin' : slug === 'harbour' ? 'roll' : slug === 'shower' ? 'choose' : 'talk', dessieStarted: 10, round: 1, teams: [], players: [] };
    const old = project(state).key;
    state.dessieStarted = 20;
    assert.notEqual(project(state).key, old);
  }
});

test('public timer metadata contains only the shared deadline and duration', () => {
  const q = projectors.quiz({ phase: 'game', g: { phase: 'question', timer: 30, cur: forbidden({ ends: 90000, q: 'Public question', opts: ['A', 'B'] }, ['a', 'pick']) } });
  assert.equal(q.endsAt, 90000); assert.equal(q.durationSeconds, 30); contract(q);
  const s = projectors.spoofer(forbidden({ phase: 'talk', timer: 120, ends: 130000 }, ['word', 'spoof', 'votes']));
  assert.equal(s.endsAt, 130000); assert.equal(s.durationSeconds, 120); contract(s);
});

test('quiz TV exposes the current question and options without reading answers or private answer sheets', () => {
  const teams = [{ name: 'Red team', wedges: ['history'], pos: 2, score: 4, asked: 3 }];
  const current = forbidden({ q: 'A public question', opts: ['First', 'Second'], ends: 90000 }, ['a', 'pick']);
  const game = forbidden({ phase: 'question', game: 'wheel', mode: 'mc', teams, turn: 0, roundNo: 2, timer: 30, cur: current }, ['qs', 'sheet', 'marks', 'used']);
  const view = projectors.quiz(forbidden({ phase: 'game', g: game }, ['ans']));
  contract(view);
  assert.equal(view.question.text, 'A public question');
  assert.deepEqual(view.question.options, ['First', 'Second']);
  assert.equal(view.answer, undefined); assert.equal(view.players[0].name, 'Red team');
  assert.equal(view.players[0].score, 1); assert.equal(view.timed, true);
});

test('quiz progress uses real public metrics and ignores answer-only revisions', () => {
  const base = { phase: 'game', seq: 1, g: { phase: 'question', game: 'wheel', turn: 0, roundNo: 1, timer: 0, teams: [{ name: 'Blue', asked: 2, wedges: ['a', 'b'], pos: 5, score: 7 }], cur: { q: 'Public question', a: 'PRIVATE_ANSWER', opts: ['Public option'] } }, sheet: { player: 'PRIVATE_SHEET' } };
  const original = JSON.stringify(base);
  const view = projectors.quiz(freeze(base));
  assert.equal(view.players[0].score, 2);
  assert.equal(view.progress.mode, 'wheel');
  assert.ok(!JSON.stringify(view).includes('PRIVATE_'));
  assert.equal(JSON.stringify(base), original);
  const changed = JSON.parse(original);
  changed.seq = 20; changed.sheet = { player: 'OTHER_PRIVATE_SHEET' };
  changed.g.cur.a = 'OTHER_PRIVATE_ANSWER'; changed.g.cur.opts = ['Updated public option'];
  assert.equal(projectors.quiz(changed).key, view.key);
  changed.g.teams[0].asked++;
  assert.notEqual(projectors.quiz(changed).key, view.key);
  changed.g.game = 'board';
  assert.equal(projectors.quiz(changed).players[0].score, 5);
  assert.equal(projectors.quiz(changed).progress.mode, 'board');
  changed.g.game = 'score';
  assert.equal(projectors.quiz(changed).players[0].score, 7);
  assert.equal(projectors.quiz(changed).progress.mode, 'score');
});

test('Harbour projection publishes its board and cash without inventing a net-worth winner', () => {
  const state = forbidden({ phase: 'end', turn: 0, rollSeq: 4, over: true, msg: 'The game is over.', own: {}, players: [{ name: 'Mara', cash: 300, hand: ['PRIVATE_HAND'] }, { name: 'Theo', cash: 900 }] }, ['offer', 'card', 'log', 'debt', 'town', 'tide']);
  const view = projectors.harbour(state);
  contract(view);
  assert.equal(view.phase, 'over');
  assert.equal(view.cue, 'winner');
  assert.deepEqual(view.players, [{ name: 'Mara', score: 300 }, { name: 'Theo', score: 900 }]);
  assert.match(view.summary, /Cash/);
  assert.match(view.summary, /full property totals/);
  assert.ok(!view.summary.includes('Mara') && !view.summary.includes('Theo'));
  assert.ok(!JSON.stringify(view).includes('PRIVATE_HAND'));
  assert.equal(view.board.kind, 'harbour'); assert.equal(view.board.msg, 'The game is over.');
});

test('Harbour projection is pure and keeps transition keys stable through non-public changes', () => {
  const state = { phase: 'buy', turn: 0, rollSeq: 2, players: [{ name: 'Mara', cash: 1500 }], offer: { secret: 'PRIVATE_OFFER' }, card: { x: 'PRIVATE_CARD' }, msg: 'Mara may buy this property.' };
  const original = JSON.stringify(state), view = projectors.harbour(freeze(state));
  assert.equal(JSON.stringify(state), original);
  const changed = JSON.parse(original); changed.offer.secret = 'NEW_OFFER'; changed.card.x = 'NEW_CARD'; changed.msg = 'NEW_MESSAGE';
  assert.equal(projectors.harbour(changed).key, view.key);
  assert.equal(projectors.harbour(changed).board.msg, 'NEW_MESSAGE');
  assert.ok(!JSON.stringify(view).includes('PRIVATE_'));
  changed.turn = 1;
  assert.notEqual(projectors.harbour(changed).key, view.key);
});

test('Shower keeps hands and unsubmitted cards private and publishes only the judging round', () => {
  const players = [{ name: 'Reader', score: 1 }, { name: 'Player', score: 2 }];
  players.forEach(player => forbidden(player, ['hand']));
  for (const phase of ['lobby', 'intro', 'pass', 'hand', 'toczar', 'choose', 'judge', 'result', 'over']) {
    const state = forbidden({ phase, round: 3, czar: 0, players, black: 0, ...(phase === 'judge' ? { subs: {}, judge: [] } : {}), ...(['result', 'over'].includes(phase) ? { last: { all: [] } } : {}) }, ['bdeck', 'wdeck', ...(['judge', 'result', 'over'].includes(phase) ? [] : ['subs', 'judge', 'last'])]);
    const view = projectors.shower(state);
    contract(view);
    assert.equal(view.timed, false);
    if (phase === 'judge') assert.match(view.summary, /human reader judges/);
    if (phase === 'result') assert.match(view.summary, /human reader has chosen/);
  }
});

test('Shower anonymous hand/submission changes neither leak nor create another public transition', () => {
  const state = { phase: 'choose', round: 1, czar: 0, players: [{ name: 'Reader', score: 0, hand: ['PRIVATE_HAND'] }, { name: 'Player', score: 0 }], black: 'PRIVATE_PROMPT', subs: { player: ['PRIVATE_SUBMISSION'] }, last: { winner: 'PRIVATE_AUTHOR' } };
  const original = JSON.stringify(state), view = projectors.shower(freeze(state));
  assert.equal(JSON.stringify(state), original);
  assert.ok(!JSON.stringify(view).includes('PRIVATE_'));
  const changed = JSON.parse(original); changed.players[0].hand = ['OTHER_PRIVATE_HAND']; changed.subs = { someone: ['OTHER_SUBMISSION'] }; changed.last.winner = 'OTHER_AUTHOR';
  assert.equal(projectors.shower(changed).key, view.key);
  changed.phase = 'judge';
  assert.notEqual(projectors.shower(changed).key, view.key);
});

test('Spoofer hides the word, roles and votes through an unresolved final guess', () => {
  const players = [{ name: 'Mara', score: 1 }, { name: 'Theo', score: 2 }];
  players.forEach(player => forbidden(player, ['role', 'word']));
  for (const phase of ['lobby', 'pass', 'peek', 'talk', 'vote', 'verdict']) {
    const state = forbidden({ phase, round: 2, timer: 120, players, ...(phase === 'verdict' ? { guess: null } : {}) }, ['word', 'cat', 'spoof', 'votes', 'accused', 'guessText', 'result', 'used', ...(phase === 'verdict' ? [] : ['guess'])]);
    const view = projectors.spoofer(state);
    contract(view);
    assert.equal(view.timed, phase === 'talk');
    if (phase === 'verdict') assert.match(view.summary, /players' screens/);
  }
});

test('Spoofer word and role changes stay private, including an unresolved final guess', () => {
  const state = { phase: 'verdict', round: 4, players: [{ name: 'Mara', score: 2 }, { name: 'Theo', score: 1 }], word: 'PRIVATE_WORD', spoof: ['PRIVATE_ROLE_ID'], guess: null, guessText: 'PRIVATE_GUESS', result: 'PRIVATE_RESULT', votes: { player: 'PRIVATE_VOTE' } };
  const original = JSON.stringify(state), view = projectors.spoofer(freeze(state));
  assert.equal(JSON.stringify(state), original);
  assert.ok(!JSON.stringify(view).includes('PRIVATE_'));
  const changed = JSON.parse(original); changed.word = 'OTHER_WORD'; changed.spoof = ['OTHER_ROLE']; changed.guessText = 'OTHER_GUESS'; changed.guess = 'right'; changed.result = 'OTHER_RESULT';
  assert.equal(projectors.spoofer(changed).key, view.key);
  assert.deepEqual(projectors.spoofer({ phase: 'talk', timer: 0, round: 1, names: ['Mara'], scores: [3] }).players, [{ name: 'Mara', score: 3 }]);
});

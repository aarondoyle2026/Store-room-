const test = require('node:test');
const assert = require('node:assert/strict');
const project = require('./quiz');
function forbidden(target, keys) { for (const key of keys) Object.defineProperty(target, key, { get() { throw Error('Private read: ' + key); } }); return target; }
function room(game) { return forbidden({ phase: 'game', g: game }, ['ans', 'sheet', 'private']); }
function normal(mode = 'wheel', phase = 'question') { return {
  game: mode, phase, mode: 'mc', timer: 30, turn: 0, roundNo: 2, rounds: 15, nRounds: 3,
  teams: [{ name: 'Blue team', wedges: ['hist'], pos: 3, score: 6, asked: 7 }],
  cur: { deck: 'hist', q: 'Which city hosted the event?', opts: ['Dublin', 'Cork', 'Galway', 'Limerick'], ends: 50000 }
}; }
test('all three turn-based quiz modes show the current public question, choices, category and timer', () => {
  for (const mode of ['wheel', 'board', 'score']) {
    const game = normal(mode); forbidden(game.cur, ['a', 'pick']); forbidden(game, ['qs', 'used', 'sheet', 'marks']);
    const view = project(room(game));
    assert.equal(view.question.text, 'Which city hosted the event?');
    assert.deepEqual(view.question.options, ['Dublin', 'Cork', 'Galway', 'Limerick']);
    assert.equal(view.question.category, 'History'); assert.equal(view.progress.team, 'Blue team');
    assert.equal(view.answer, undefined); assert.equal(view.endsAt, 50000); assert.equal(view.timed, true);
  }
});
test('a revealed result keeps the question on screen and identifies the correct and chosen answers', () => {
  for (const mode of ['wheel', 'board', 'score']) {
    const game = normal(mode, 'result'); Object.assign(game.cur, { a: 'Galway', pick: 'Cork', ok: false });
    const view = project(room(game));
    assert.equal(view.question.options.length, 4); assert.equal(view.answer.text, 'Galway');
    assert.equal(view.answer.index, 2); assert.equal(view.answer.chosenIndex, 1); assert.equal(view.answer.outcome, 'Not this time');
    assert.equal(view.timed, false); assert.equal(view.endsAt, undefined);
  }
});
test('open answer questions stay private until the judge explicitly reveals the answer', () => {
  const game = normal(); game.mode = 'open'; forbidden(game.cur, ['a', 'opts', 'pick']);
  assert.deepEqual(project(room(game)).question.options, []); assert.equal(project(room(game)).answer, undefined);
  const shown = normal(); shown.mode = 'open'; Object.assign(shown.cur, { shown: true, a: 'Galway' }); forbidden(shown.cur, ['opts', 'pick']);
  const view = project(room(shown)); assert.equal(view.answer.text, 'Galway'); assert.equal(view.timed, false);
});
test('pub quiz projects only the selected question and does not touch future questions or any answers', () => {
  const current = forbidden({ r: 2, deck: 'gk', q: 'How many sides has a hexagon?' }, ['a']);
  const questions = []; questions[10] = current;
  Object.defineProperty(questions, 11, { get() { throw Error('Future question accessed'); } });
  const game = forbidden({ phase: 'pubq', game: 'pub', qi: 10, roundNo: 2, nRounds: 5, qs: questions, teams: [] }, ['cur', 'sheet', 'marks', 'used']);
  const view = project(room(game));
  assert.equal(view.question.text, 'How many sides has a hexagon?'); assert.equal(view.question.number, 1); assert.equal(view.question.total, 10);
  assert.equal(view.answer, undefined); assert.equal(view.progress.team, 'All teams'); assert.equal(view.progress.current, 2);
});
test('pub marking reveals only the completed current round answer key and never team answer sheets', () => {
  const previous = forbidden({ r: 1 }, ['q', 'a']);
  const current = { r: 2, deck: 'sci', q: 'Which planet?', a: 'Mars' };
  const later = forbidden({ r: 3 }, ['q', 'a']);
  const game = forbidden({ phase: 'mark', game: 'pub', qi: 1, roundNo: 2, qs: [previous, current, later], teams: [] }, ['cur', 'sheet', 'marks', 'used']);
  const view = project(room(game));
  assert.equal(view.answer.text, 'Mars'); assert.equal(view.review.length, 1); assert.equal(view.review[0].answer, 'Mars');
  assert.equal(view.review[0].category, 'Science & Nature'); assert.equal(view.timed, false);
});
test('turn and break screens do not inspect stale questions, answers or stored question pools', () => {
  for (const phase of ['lobby', 'spin', 'roundEnd', 'pubBreak', 'over']) {
    const game = forbidden({ phase, game: 'wheel', turn: 0, teams: [{ name: 'Blue', asked: 1, wedges: [] }] }, ['cur', 'qs', 'used', 'sheet', 'marks']);
    assert.equal(project(room(game)).question, undefined);
  }
});
test('the projector bounds malformed public text without mutating state', () => {
  const game = normal(); Object.assign(game.cur, { q: '<img src=x>' + 'x'.repeat(2000), opts: ['A'.repeat(700), 123, null], a: 'SECRET' });
  const before = JSON.stringify(game), view = project(room(game));
  assert.equal(view.question.text.length, 1000); assert.equal(view.question.options[0].length, 500);
  assert.equal(view.question.options[1], ''); assert.ok(!JSON.stringify(view).includes('SECRET'));
  assert.equal(JSON.stringify(game), before);
});

const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const quizPage = fs.readFileSync(path.join(__dirname, '../quiz.html'), 'utf8');
function hostControls({ host = true, phase = 'spin', mode = 'wheel', spinning = false } = {}) {
  const game = { phase, game: mode, mode: 'mc', turn: 1, seq: 2, teams: [{ name: 'Host team' }, { name: 'Playing team' }] };
  const elements = {}, called = [];
  const room = { state: { phase: 'game', g: { ...game } }, isHost: () => host };
  const ctx = { ON: true, room, G: game, editing: false, spinning, rolling: false, stagePublicAction: false, oMe: () => ({ team: 0 }), oPlayersOn: () => [{}], $: id => elements[id] || null };
  vm.createContext(ctx);
  const canAct = quizPage.slice(quizPage.indexOf('function canAct(){'), quizPage.indexOf('function canJudge(){'));
  const hook = quizPage.slice(quizPage.indexOf('function quizStageActions(){'), quizPage.indexOf('if(window.DessieStageControls)DessieStageControls.attachHost'));
  vm.runInContext(canAct + hook, ctx);
  for (const id of ['spin', 'next', 'ostart', 'show', 'pnext', 'pround', 'pfinal', 'again']) elements[id] = { textContent: id, onclick() { called.push({ id, canAct: ctx.canAct() }); } };
  return { ctx, elements, game, room, called };
}
test('laptop public quiz actions let the host coordinate another team without granting phone answer privileges', () => {
  const h = hostControls(); assert.equal(h.ctx.canAct(), false);
  assert.deepEqual(Array.from(h.ctx.quizStageActions(), action => action.id), ['spin']);
  assert.equal(h.ctx.quizStageExecute('spin'), true); assert.deepEqual(h.called, [{ id: 'spin', canAct: true }]);
  assert.equal(h.ctx.stagePublicAction, false); assert.equal(h.ctx.canAct(), false);
  assert.equal(h.ctx.quizStageExecute('gotIt'), false); assert.equal(h.ctx.quizStageExecute('opt'), false);
});
test('the quiz host action hook rejects non-hosts, busy spins and stale phase versions', () => {
  const guest = hostControls({ host: false }); assert.equal(guest.ctx.quizStageActions().length, 0); assert.equal(guest.ctx.quizStageExecute('spin'), false);
  const busy = hostControls({ spinning: true }); assert.equal(busy.ctx.quizStageActions().length, 0);
  const stale = hostControls(); stale.game.seq++; assert.equal(stale.ctx.quizStageActions().length, 0);
});
test('quiz public action availability follows the actual phase and never includes judging or choices', () => {
  const expected = { spin: 'spin', roundEnd: 'spin', result: 'next', pubq: 'pnext', pubBreak: 'pround', mark: 'pfinal', over: 'again' };
  for (const [phase, action] of Object.entries(expected)) {
    const h = hostControls({ phase }); assert.deepEqual(Array.from(h.ctx.quizStageActions(), item => item.id), [action]);
  }
  const hidden = hostControls({ phase: 'question' }); assert.equal(hidden.ctx.quizStageActions().length, 0);
  hidden.game.mode = 'open'; hidden.game.cur = { shown: false }; assert.deepEqual(Array.from(hidden.ctx.quizStageActions(), item => item.id), ['show']);
  hidden.game.cur.shown = true; assert.equal(hidden.ctx.quizStageActions().length, 0);
});

/* End-to-end browser tests: a laptop stage plus phones play the real game pages together.
   Run with:  node --test tests/e2e/*.e2e.js   (needs Playwright + Chromium; see tests/e2e/README.md). */
const test = require('node:test');
const assert = require('node:assert/strict');
const { world, text, until, showData } = require('./harness');
const DATA = showData();
const STEMS = {}, CARDS = {};
for (const [id, d] of Object.entries(DATA)) {
  for (const row of [...d.quiz.easy, ...d.quiz.hard]) STEMS[row.split('|')[0]] = { id, answer: row.split('|')[1] };
  for (const t of d.clues) CARDS[t] = id;
}
const cardsIn = s => Object.keys(CARDS).filter(t => t.length > 4 && s.includes(t));
const T = { timeout: 360000 };
/* A real game has timers and animations; a timing hiccup gets one fresh retry, a real failure fails twice. */
const retry = fn => async t => { try { await fn(); } catch (e) { t.diagnostic('retrying after: ' + e.message); await fn(); } };

async function room(w, game, laptopLink) {
  const host = await w.page('host phone', { mobile: true });
  await host.goto(w.base + '/games/' + game + '.html');
  await host.fill('#po-name', 'Aaron'); await host.click('#po-create');
  const code = await until(() => (w.tables.hb_rooms || [])[0]?.code, 'room code');
  const guest = await w.page('guest phone', { mobile: true });
  await guest.goto(w.base + '/games/' + game + '.html');
  await guest.fill('#po-name', 'Niamh'); await guest.fill('#po-code', code); await guest.click('#po-join');
  await until(async () => (await text(host)).includes('Niamh'), 'guest to appear on host phone');
  const laptop = await w.page('laptop');
  await laptop.goto(w.base + '/games/?mode=laptop');
  await laptop.click('text=' + laptopLink);
  const stage = await until(() => laptop.frames().find(f => /tv\.html/.test(f.url())), 'laptop stage');
  await stage.waitForSelector('#room-code'); await stage.fill('#room-code', code); await stage.click('#connect-button');
  await until(async () => (await text(stage)).includes(code), 'laptop to join the room');
  return { host, guest, laptop, stage, code };
}
async function chooseTvComedy(host) {
  await clickWhenReady(host, 'Change teams or decks', 'deck settings');
  const clear = await host.$('button:has-text("Clear")'); if (clear) await clear.click();
  await clickWhenReady(host, 'TV Comedy Night', 'TV Comedy Night preset');
  const save = await host.$('button:has-text("Save")'); if (save) await save.click();
}
async function clickWhenReady(pg, label, what) {
  const b = await until(async () => { for (const x of await pg.$$(`button:has-text("${label}"):enabled`)) if (await x.isVisible()) return x; }, what);
  await b.click();
}

test('Big Night Quiz: laptop, two phones and TV Comedy Night questions; answer stays hidden until the result', T, retry(async () => {
  const w = await world();
  try {
    const { host, stage } = await room(w, 'quiz', 'CONFIDENTLY INCORRECT');
    await chooseTvComedy(host);
    assert.match(await text(host), /The Simpsons · Friends · Big Bang Theory/);
    await host.click('text=Start the quiz');
    await clickWhenReady(host, 'Spin the wheel', 'spin button');
    const stem = await until(async () => { const s = await text(stage); return Object.keys(STEMS).find(q => s.includes(q)); }, 'a TV Comedy Night question on the laptop');
    assert.ok(!(await text(stage)).includes('Answer ·'), 'laptop must not reveal the answer while the team is answering');
    await until(async () => (await text(host)).includes(stem), 'the question on the answering phone');
    const opt = await until(async () => { for (const b of await host.$$('button:enabled')) { const t = (await b.textContent()).trim(); if (/^[ABCD]\S/.test(t) && await b.isVisible()) return b; } }, 'answer buttons');
    await opt.click();
    await until(async () => (await text(stage)).includes('Answer · ' + STEMS[stem].answer), 'the laptop to reveal the correct answer');
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}));

test('Thirty Seconds Flat: describer gets TV cards, the laptop board never shows them', T, retry(async () => {
  const w = await world();
  try {
    const { host, guest, stage } = await room(w, 'thirty', 'FAST TALK');
    await chooseTvComedy(host);
    await host.click('text=Start the game');
    await clickWhenReady(host, 'Roll the dice', 'dice');
    await clickWhenReady(host, 'Start the turn', 'start turn');
    const cards = await until(async () => { const c = cardsIn(await text(host)); return c.length >= 3 && c; }, 'cards on the describer phone');
    assert.ok(cards.every(t => CARDS[t]), 'every card comes from the refreshed TV decks');
    assert.deepEqual(cardsIn(await text(stage)), [], 'laptop board shows no card');
    await until(async () => cardsIn(await text(guest)).sort().join('|') === cards.sort().join('|'), 'the opposing team to see the same cards (anti-cheat)');
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}));

test('Forehead Frenzy: every TV pack has 400 cards; only the clue-giver sees the card', T, retry(async () => {
  const w = await world();
  try {
    const { host, guest, stage } = await room(w, 'forehead', 'WEAR YOUR CONFUSION');
    const sel = await until(async () => { for (const s of await host.$$('select')) { const o = await s.evaluate(e => [...e.options].map(x => [x.value, x.textContent])); if (o.some(x => x[1].startsWith('The Simpsons ('))) return { s, o }; } }, 'pack picker');
    for (const name of ['Friends', 'The Big Bang Theory', 'The Simpsons']) assert.ok(sel.o.some(x => x[1] === name + ' (400)'), name + ' pack has 400 cards');
    await sel.s.selectOption(sel.o.find(x => x[1].startsWith('The Simpsons ('))[0]);
    await clickWhenReady(host, 'Start', 'start the game');
    await clickWhenReady(host, 'round', 'start the first round');
    const seen = await until(async () => { const c = cardsIn(await text(guest)); return c.length && c; }, 'a card on the clue-giver phone');
    assert.ok(seen.every(t => CARDS[t] === 'simpsons'));
    assert.deepEqual(cardsIn(await text(host)), [], 'the guesser cannot see the card');
    assert.deepEqual(cardsIn(await text(stage)), [], 'the laptop never shows the card');
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}));

test('Hit the Buzzer: one-phone test mode plays the refreshed show questions', T, retry(async () => {
  const w = await world();
  try {
    const p = await w.page('tester'); await p.setViewportSize({ width: 1400, height: 800 });
    await p.goto(w.base + '/quizshow/test.html?bots=3');
    const tv = await until(() => p.frames().find(f => /index\.html/.test(f.url())), 'studio frame');
    const ph = await until(() => p.frames().find(f => /play\.html/.test(f.url())), 'phone frame');
    const decks = await until(() => tv.evaluate(() => window.QDECKS && QDECKS.filter(d => ['friends', 'bbt', 'simpsons'].includes(d.id)).map(d => [d.id, d.q.length + d.h.length])), 'decks');
    assert.deepEqual(decks, [['friends', 400], ['bbt', 400], ['simpsons', 400]]);
    await ph.waitForSelector('#name'); await ph.fill('#name', 'Aaron');
    await ph.click('button:has-text("Róisín")'); await ph.click('#go');
    await tv.evaluate(() => { const keep = QDECKS.filter(d => ['friends', 'bbt', 'simpsons'].includes(d.id)); QDECKS.length = 0; keep.forEach(d => QDECKS.push(d)); });
    await clickWhenReady(ph, 'Start', 'start the show');
    const q = await until(() => tv.evaluate(() => { const s = window.QSTV && QSTV.state(); return s && s.q && s.q.text; }), 'first question', 60000);
    assert.ok(STEMS[q], 'question comes from the refreshed TV decks: ' + q);
    assert.deepEqual(w.errors, []);
  } finally { await w.close(); }
}));

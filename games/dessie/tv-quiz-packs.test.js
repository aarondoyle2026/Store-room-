const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const files = ['tv-simpsons.js', 'tv-friends.js', 'tv-big-bang.js'];
const ids = ['simpsons', 'friends', 'bbt'];
const retired = require('./fixtures/tv-retired.json');
function pack(file) { return require(path.join(__dirname, '../data', file)); }
function norm(s) { return String(s).normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9]/g, ''); }
function questionKey(row) { return norm(row.split('|')[0]); }
function quizScope(registry) {
  const html = fs.readFileSync(path.join(__dirname, '../quiz.html'), 'utf8');
  const start = html.indexOf('const DECKS='), end = html.indexOf('const COLORS=');
  const ctx = { window: { SeanieTVPacks: registry } }; vm.createContext(ctx);
  vm.runInContext(html.slice(start, end) + ';this.rows=DECKS;this.presets=PRESETS;', ctx);
  return { decks: JSON.parse(JSON.stringify(ctx.rows)), presets: JSON.parse(JSON.stringify(ctx.presets)) };
}
const registry = () => Object.fromEntries(files.map((file, i) => [ids[i], pack(file)]));

test('each show has exactly 400 valid quiz questions with unique stems and four distinct options', () => {
  for (const [index, file] of files.entries()) {
    const data = pack(file); assert.equal(data.id, ids[index]);
    const rows = [...data.quiz.easy, ...data.quiz.hard]; assert.equal(rows.length, 400, file);
    assert.ok(data.quiz.easy.length >= 100 && data.quiz.hard.length >= 100, file + ' keeps a real hard tier');
    const seen = new Set();
    for (const row of rows) {
      const parts = row.split('|'); assert.equal(parts.length, 5, row); assert.ok(parts.every(s => s.trim()), row);
      assert.equal(new Set(parts.slice(1).map(s => s.normalize('NFKC').trim().toLowerCase())).size, 4, row);
      const key = questionKey(row); assert.ok(!seen.has(key), 'Duplicate question: ' + parts[0]); seen.add(key);
    }
  }
});

test('no refreshed question or card repeats retired pre-refresh material', () => {
  for (const [index, file] of files.entries()) {
    const data = pack(file), id = ids[index];
    const oldStems = new Set(retired.quiz[id].map(questionKey));
    for (const row of [...data.quiz.easy, ...data.quiz.hard]) assert.ok(!oldStems.has(questionKey(row)), 'retired question returned: ' + row);
    const oldCards = new Set(retired.cards[id].map(norm));
    for (const card of data.clues) assert.ok(!oldCards.has(norm(card)), 'retired card returned: ' + card);
  }
});

test('the quiz plays only the refreshed rows for each show and leaves every other deck alone', () => {
  const withData = quizScope(registry()), without = quizScope({});
  for (const [index, file] of files.entries()) {
    const data = pack(file), deck = withData.decks.find(d => d.id === ids[index]);
    assert.ok(deck, ids[index] + ' deck present');
    assert.deepEqual(deck.q, data.quiz.easy); assert.deepEqual(deck.h, data.quiz.hard);
  }
  assert.equal(withData.decks.filter(d => d.id === 'simpsons').length, 1);
  const others = d => !ids.includes(d.id);
  assert.deepEqual(withData.decks.filter(others), without.decks.filter(others));
  assert.deepEqual(Array.from(withData.presets['TV Comedy Night']), ids);
  assert.ok(withData.presets['Film & TV'].includes('friends') && withData.presets['Pop culture'].includes('bbt'));
});

test('a missing show script withdraws that deck instead of reviving retired questions', () => {
  const { decks, presets } = quizScope({});
  for (const id of ids) assert.ok(!decks.some(d => d.id === id), id + ' withdrawn');
  for (const ids2 of Object.values(presets)) assert.ok(ids2.every(id => decks.some(d => d.id === id)), 'presets only name playable decks');
  const html = fs.readFileSync(path.join(__dirname, '../quiz.html'), 'utf8');
  assert.ok(!/(HARD|XQ|XH)\.(friends|bbt|simpsons)\b/.test(html), 'legacy show question banks removed');
});

test('the three show files register together without overwriting each other', () => {
  const ctx = { window: {} }; vm.createContext(ctx);
  for (const file of files) vm.runInContext(fs.readFileSync(path.join(__dirname, '../data', file), 'utf8'), ctx);
  assert.deepEqual(Object.keys(ctx.window.SeanieTVPacks).sort(), [...ids].sort());
  for (const id of ids) {
    const data = ctx.window.SeanieTVPacks[id];
    for (const field of ['clues', 'heads']) {
      assert.equal(data[field].length, 400);
      assert.equal(new Set(data[field].map(s => s.trim().toLowerCase())).size, 400);
      assert.ok(data[field].every(s => typeof s === 'string' && s.trim() && s.length <= 60));
    }
  }
});

test('shows do not share a card, so the TV Comedy Night mix has no repeats', () => {
  const all = files.flatMap(file => pack(file).clues.map(norm));
  assert.equal(new Set(all).size, all.length);
});

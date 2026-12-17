const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const files = { simpsons: 'tv-simpsons.js', friends: 'tv-friends.js', bbt: 'tv-big-bang.js' };
const ids = Object.keys(files);
const retired = require('../games/dessie/fixtures/tv-retired.json');
const key = row => row.split('|')[0].toLowerCase().replace(/[^a-z0-9]/g, '');
function load(withData) {
  const ctx = { window: {} }; vm.createContext(ctx);
  if (withData) for (const id of ids) vm.runInContext(fs.readFileSync(path.join(__dirname, '../games/data', files[id]), 'utf8'), ctx);
  vm.runInContext(fs.readFileSync(path.join(__dirname, 'questions.js'), 'utf8') + ';this.D=QDECKS;', ctx);
  return JSON.parse(JSON.stringify(ctx.D));
}
test('Hit the Buzzer plays the 400 refreshed questions for each show and none of the retired ones', () => {
  const decks = load(true);
  for (const id of ids) {
    const data = require(path.join(__dirname, '../games/data', files[id]));
    const d = decks.find(x => x.id === id); assert.ok(d, id + ' deck present');
    assert.deepEqual(d.q, data.quiz.easy); assert.deepEqual(d.h, data.quiz.hard);
    assert.equal(d.q.length + d.h.length, 400);
    const old = new Set(retired.quiz[id].map(key));
    assert.ok([...d.q, ...d.h].every(r => !old.has(key(r))), 'no retired question in ' + id);
  }
  assert.deepEqual(decks.map(d => d.id).slice(7, 10), ['friends', 'bbt', 'simpsons'], 'Simpsons sits after Big Bang');
});
test('other Hit the Buzzer decks are untouched and a missing show script withdraws the deck', () => {
  const withData = load(true), without = load(false);
  for (const id of ids) assert.ok(!without.some(d => d.id === id), id + ' withdrawn without data');
  assert.deepEqual(withData.filter(d => !ids.includes(d.id)), without);
  const src = fs.readFileSync(path.join(__dirname, 'questions.js'), 'utf8');
  for (const row of [...retired.quiz.friends, ...retired.quiz.bbt]) assert.ok(!src.includes(row), 'retired row removed from source');
  const html = fs.readFileSync(path.join(__dirname, 'index.html'), 'utf8');
  const order = ['tv-simpsons.js', 'tv-friends.js', 'tv-big-bang.js', 'questions.js'].map(f => html.indexOf(f));
  assert.ok(order.every(i => i > 0) && order.every((v, i) => !i || v > order[i - 1]), 'show data loads before questions.js');
});

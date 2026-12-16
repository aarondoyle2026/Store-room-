const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ids = ['simpsons', 'friends', 'bbt'];
const fixture = Object.fromEntries(ids.map((id, i) => [id, {
  id, name: ['The Simpsons', 'Friends', 'The Big Bang Theory'][i], icon: ['🍩', '☕', '⚛'][i], color: ['#ffd60a', '#f9c80e', '#4ea8de'][i],
  clues: ['Brand new ' + id + ' clue', 'HOMER'], heads: ['Brand new ' + id + ' head card', 'HOMER']
}]));
function registry(game, packs) {
  const html = fs.readFileSync(path.join(__dirname, '../' + game + '.html'), 'utf8');
  const start = html.indexOf('const P = ['), end = html.indexOf(game === 'thirty' ? '\nconst $=id=>' : '\nconst CUSTOM', start);
  assert.ok(start >= 0 && end > start);
  const context = { window: { SeanieTVPacks: packs } };
  vm.runInNewContext(html.slice(start, end) + ';this.packs=P;' + (game === 'thirty' ? 'this.presets=PRESETS;' : ''), context);
  return { packs: JSON.parse(JSON.stringify(context.packs)), presets: context.presets };
}
for (const game of ['thirty', 'forehead']) {
  test(game + ' adds show cards without changing pack IDs, order or other decks', () => {
    const before = registry(game, undefined), after = registry(game, fixture);
    assert.deepEqual(after.packs.map(p => p.id), before.packs.map(p => p.id));
    for (const pack of after.packs) {
      const old = before.packs.find(p => p.id === pack.id);
      if (ids.includes(pack.id)) {
        const words = new Set(pack.w.map(w => w.toLowerCase()));
        for (const word of old.w) assert.ok(words.has(word.toLowerCase()), 'existing card retained: ' + word);
        assert.ok(pack.w.includes('Brand new ' + pack.id + (game === 'thirty' ? ' clue' : ' head card')));
        assert.equal(words.size, pack.w.length, 'case variants do not become repeated cards');
      } else if (pack.id !== 'mix') assert.deepEqual(pack, old, 'unrelated pack unchanged: ' + pack.id);
    }
    if (game === 'forehead') {
      const mixed = after.packs.find(p => p.id === 'mix');
      for (const id of ids) assert.ok(mixed.w.includes('Brand new ' + id + ' head card'));
    } else assert.deepEqual(Array.from(after.presets['TV Comedy Night']()), ids);
  });
  test(game + ' keeps legacy packs usable when a show data script is missing', () => {
    const { packs } = registry(game, {});
    for (const id of ids) {
      const pack = packs.find(p => p.id === id);
      assert.ok(pack && pack.w.length >= 40, 'legacy show cards remain available');
    }
  });
}

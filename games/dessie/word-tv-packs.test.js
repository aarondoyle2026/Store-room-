const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const vm = require('node:vm');
const ids = ['simpsons', 'friends', 'bbt'];
const files = { simpsons: 'tv-simpsons.js', friends: 'tv-friends.js', bbt: 'tv-big-bang.js' };
const retired = require('./fixtures/tv-retired.json');
const norm = s => String(s).normalize('NFKC').toLowerCase().replace(/[‘’]/g, "'").replace(/[^a-z0-9]/g, '');
const real = () => Object.fromEntries(ids.map(id => [id, require(path.join(__dirname, '../data', files[id]))]));
function registry(game, packs) {
  const html = fs.readFileSync(path.join(__dirname, '../' + game + '.html'), 'utf8');
  const start = html.indexOf('const P = ['), end = html.indexOf(game === 'thirty' ? '\nconst $=id=>' : '\nconst CUSTOM', start);
  assert.ok(start >= 0 && end > start);
  const context = { window: { SeanieTVPacks: packs } };
  vm.runInNewContext(html.slice(start, end) + ';this.packs=P;' + (game === 'thirty' ? 'this.presets=PRESETS;' : ''), context);
  return { packs: JSON.parse(JSON.stringify(context.packs)), presets: context.presets };
}
for (const game of ['thirty', 'forehead']) {
  const field = game === 'thirty' ? 'clues' : 'heads';
  test(game + ' plays exactly the 400 refreshed cards per show and leaves other packs alone', () => {
    const data = real(), withData = registry(game, data), without = registry(game, {});
    for (const id of ids) {
      const pack = withData.packs.find(p => p.id === id);
      assert.ok(pack, id + ' pack present');
      assert.deepEqual(pack.w, data[id][field]);
      assert.equal(pack.w.length, 400);
      const oldCards = new Set(retired.cards[id].map(norm));
      assert.ok(pack.w.every(w => !oldCards.has(norm(w))), 'no retired card returns in ' + id);
    }
    const others = p => !ids.includes(p.id) && p.id !== 'mix';
    assert.deepEqual(withData.packs.filter(others), without.packs.filter(others), 'unrelated packs unchanged');
    assert.deepEqual(withData.packs.filter(others).map(p => p.id), without.packs.filter(others).map(p => p.id));
    if (game === 'forehead') {
      const mixed = withData.packs.find(p => p.id === 'mix');
      for (const id of ids) for (const w of data[id].heads.slice(0, 20)) assert.ok(mixed.w.includes(w));
    } else assert.deepEqual(Array.from(withData.presets['TV Comedy Night']()), ids);
  });
  test(game + ' withdraws a show pack when its data script is missing instead of reviving retired cards', () => {
    const { packs } = registry(game, {});
    for (const id of ids) assert.ok(!packs.some(p => p.id === id), id + ' withdrawn');
    const html = fs.readFileSync(path.join(__dirname, '../' + game + '.html'), 'utf8');
    for (const id of ids) {
      assert.ok(!html.includes(', "' + id + '": ['), 'legacy ' + id + ' card list removed');
      assert.ok(html.includes('\n ["' + id + '",'), id + ' pack slot kept for ordering');
    }
  });
}

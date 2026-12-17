/* Browser test harness: serves the repo, opens laptop and phone pages in headless Chromium and links them through
   fake-supabase.js (the real supabase-js file is swapped out), so whole games can be played without the network. */
const { chromium, devices } = require('playwright');
const http = require('http'), fs = require('fs'), path = require('path');
const ROOT = path.resolve(__dirname, '../..');
const FAKE = fs.readFileSync(path.join(__dirname, 'fake-supabase.js'), 'utf8');
const TYPES = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.mp3': 'audio/mpeg', '.woff2': 'font/woff2' };

function serve() {
  return new Promise(resolve => {
    const s = http.createServer((req, res) => {
      let f = path.join(ROOT, decodeURIComponent(req.url.split('?')[0]));
      if (!f.startsWith(ROOT)) { res.writeHead(403); return res.end(); }
      if (fs.existsSync(f) && fs.statSync(f).isDirectory()) f = path.join(f, 'index.html');
      if (!fs.existsSync(f)) { res.writeHead(404); return res.end(); }
      res.writeHead(200, { 'Content-Type': TYPES[path.extname(f)] || 'application/octet-stream' });
      fs.createReadStream(f).pipe(res);
    }).listen(0, () => resolve(s));
  });
}

async function world() {
  const srv = await serve();
  const base = `http://localhost:${srv.address().port}`;
  const browser = await chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', '--autoplay-policy=no-user-gesture-required'] });
  const tables = {}, subs = [], errors = [];
  const match = (row, filters) => filters.every(([k, v]) => String(row[k]) === String(v));
  const deliver = (sub, kind, payload) => sub.page.evaluate(([i, k, p]) => window.__sbDeliver && window.__sbDeliver(i, k, p), [sub.id, kind, payload]).catch(() => {});

  async function page(name, { mobile = false } = {}) {
    const ctx = await browser.newContext(mobile ? { ...devices['iPhone 13'] } : { viewport: { width: 1366, height: 768 }, permissions: ['camera', 'microphone'] });
    await ctx.route(/^https?:\/\/(?!localhost)/, r => r.abort());
    await ctx.route(/supabase-[\d.]+\.min\.js/, r => r.fulfill({ contentType: 'application/javascript', body: FAKE }));
    const p = await ctx.newPage();
    p.name = name;
    p.on('pageerror', e => errors.push(`${name}: ${e.message}`));
    await p.exposeFunction('__sb', async raw => {
      const q = JSON.parse(raw), t = (tables[q.table] = tables[q.table] || []);
      let out = [];
      if (q.op === 'insert') {
        for (const row of [].concat(q.data)) {
          if (t.some(x => x.code === row.code)) return JSON.stringify({ data: null, error: { code: '23505', message: 'duplicate key' } });
          t.push({ ...row }); out.push({ ...row });
        }
      } else if (q.op === 'upsert') {
        for (const row of [].concat(q.data)) { const i = t.findIndex(x => x.code === row.code); if (i >= 0) Object.assign(t[i], row); else t.push({ ...row }); out.push({ ...row }); }
      } else if (q.op === 'update') {
        for (const row of t) if (match(row, q.filters)) {
          Object.assign(row, q.data); out.push({ ...row });
          for (const s of subs) for (const h of s.h) {
            if (h.kind === 'postgres_changes' && h.filter && h.filter.table === q.table && (!h.filter.filter || h.filter.filter === 'code=eq.' + row.code)) deliver(s, 'postgres_changes', { eventType: 'UPDATE', new: { ...row }, old: {} });
          }
        }
      } else if (q.op === 'delete') {
        for (let i = t.length - 1; i >= 0; i--) if (match(t[i], q.filters)) { out.push(t[i]); t.splice(i, 1); }
      } else out = t.filter(r => match(r, q.filters)).map(r => ({ ...r }));
      return JSON.stringify({ data: q.single ? (out[0] || null) : out, error: null });
    });
    await p.exposeFunction('__sbSub', async raw => { const x = JSON.parse(raw); subs.push({ page: p, id: x.id, name: x.name, h: x.h }); return 'ok'; });
    await p.exposeFunction('__sbUnsub', async id => { const i = subs.findIndex(s => s.page === p && String(s.id) === id); if (i >= 0) subs.splice(i, 1); return 'ok'; });
    await p.exposeFunction('__sbSend', async raw => {
      const x = JSON.parse(raw);
      for (const s of subs) if (s.name === x.name && !(s.page === p && s.id === x.id)) deliver(s, 'broadcast', x.msg);
      return 'ok';
    });
    return p;
  }
  return { base, page, errors, tables, close: async () => { await browser.close(); srv.close(); } };
}

const text = frame => frame.evaluate(() => document.body.innerText);
async function until(fn, what, ms = 20000) {
  const end = Date.now() + ms; let last;
  while (Date.now() < end) { try { last = await fn(); if (last) return last; } catch (e) { last = e; } await new Promise(r => setTimeout(r, 250)); }
  throw new Error('Timed out waiting for ' + what + (last instanceof Error ? ': ' + last.message : ''));
}
function showData() {
  const files = { friends: 'tv-friends.js', bbt: 'tv-big-bang.js', simpsons: 'tv-simpsons.js' }, out = {};
  for (const [id, f] of Object.entries(files)) out[id] = require(path.join(ROOT, 'games/data', f));
  return out;
}
module.exports = { world, text, until, showData };

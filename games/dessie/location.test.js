const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const source = fs.readFileSync(require('node:path').join(__dirname, 'location.js'), 'utf8');
function fixture() {
  const events = {}, ids = {}, starts = [], calls = [], copies = [];
  function node(id) {
    return ids[id] = { value: '', textContent: '', hidden: false, disabled: false, attrs: {}, events: {}, contentWindow: {},
      addEventListener(type, fn) { this.events[type] = fn; },
      setAttribute(k,v) { this.attrs[k] = v; }, getAttribute(k) { return this.attrs[k]; }, focus() {}, select() {} };
  }
  for (const id of ['game-display','start-location-camera','location-name','camera-message','location-title','location-share','location-status','location-link','enable-location-voice','copy-location']) node(id);
  ids['start-location-camera'].disabled = true; ids['location-share'].hidden = true;
  let stopped = 0, destroyed = 0, voiceClicks = 0;
  const voice = { getAttribute() { return voiceClicks ? 'true' : 'false'; }, click() { voiceClicks++; } };
  ids['game-display'].contentDocument = { querySelector() { return voice; } };
  const location = { href: 'https://example.test/games/laptop.html?game=thirty#ABCDE', origin:'https://example.test', pathname:'/games/laptop.html', search:'?game=thirty', hash:'#ABCDE', replace() {} };
  const camera = { on:false, pending:false, setName() {}, onChange(fn) { this.change=fn; }, async start(code,name) { starts.push({code,name}); this.on=true; this.change(); return true; }, stop() { stopped++; this.on=false; this.pending=false; if (this.change) this.change(); }, destroy() { destroyed++; this.stop(); } };
  const win = { addEventListener(type,fn) { events[type]=fn; }, DessieGames:require('./games'), HB_ONLINE:{url:'https://db.test',key:'public'}, supabase:{createClient() { return {}; }}, DessieCamera:{create(options) { calls.push(options); return camera; }}, crypto:null };
  const ctx = { window:win, document:{body:{setAttribute() {}},getElementById(id) { return ids[id]; }}, location, history:{replaceState() {}}, navigator:{clipboard:{writeText:async text=>copies.push(text)}}, sessionStorage:{getItem() { return ''; },setItem() {}}, URL, URLSearchParams, Promise, Date, Math, DessieGames:win.DessieGames };
  vm.runInNewContext(source,ctx);
  function room(data={},origin=location.origin,from=ids['game-display'].contentWindow) { events.message({origin,source:from,data:{type:'dessie:location-room',game:'thirty',connected:true,code:'ABCDE',...data}}); }
  return { ids, starts, calls, room, events, camera, copies, get stopped() { return stopped; }, get destroyed() { return destroyed; }, get voiceClicks() { return voiceClicks; } };
}
test('location displays a shared room without joining as a player or requesting a camera', () => {
  const f=fixture();
  assert.equal(f.ids['game-display'].src,'tv.html?game=thirty&embed=1&location=1&v=laptop-show-1#ABCDE');
  assert.equal(f.ids['start-location-camera'].disabled,true);
  assert.equal(f.calls.length,0); assert.equal(f.starts.length,0);
});
test('only the selected game frame at the same origin can enable a location room', () => {
  const f=fixture();
  f.room({},'https://evil.test'); f.room({},'https://example.test',{}); f.room({game:'shower'}); f.room({code:'ABC!'});
  assert.equal(f.ids['start-location-camera'].disabled,true);
  f.room(); assert.equal(f.ids['start-location-camera'].disabled,false);
  assert.equal(f.ids['location-link'].value,'https://example.test/games/laptop.html?game=thirty#ABCDE');
  assert.equal(f.calls.length,0);
});
test('cameras require a location name and a deliberate click, and leaving does not disconnect the game', async () => {
  const f=fixture(); f.room();
  await f.ids['start-location-camera'].events.click(); assert.equal(f.starts.length,0);
  f.ids['location-name'].value="Aaron's house";
  await f.ids['start-location-camera'].events.click();
  assert.equal(f.starts.length,1); assert.equal(f.starts[0].code,'ABCDE'); assert.equal(f.starts[0].name,"Aaron's house");
  assert.equal(f.calls[0].channelPrefix,'location_vid_thirty_'); assert.equal(f.calls[0].layout,false);
  f.ids['location-name'].value=''; await f.ids['start-location-camera'].events.click();
  assert.equal(f.stopped,1); assert.equal(f.ids['start-location-camera'].disabled,false);
  assert.equal(f.ids['location-share'].hidden,false);
});
test('changing or leaving the shared game ends its old call and disables stale room access', async () => {
  const f=fixture(); f.room(); f.ids['location-name'].value='House'; await f.ids['start-location-camera'].events.click();
  f.room({connected:false,code:''}); assert.equal(f.stopped,1); assert.equal(f.ids['start-location-camera'].disabled,true); assert.equal(f.ids['location-share'].hidden,true);
  f.room({code:'FGHJK'}); assert.equal(f.ids['start-location-camera'].disabled,false); assert.match(f.ids['location-link'].value,/#FGHJK$/);
  f.events.pagehide(); assert.equal(f.destroyed,1);
  const count=f.starts.length; await f.ids['start-location-camera'].events.click(); assert.equal(f.starts.length,count);
});
test('voice enabling does not toggle an already-enabled laptop off, and invitations are copyable', async () => {
  const f=fixture(); f.room();
  f.ids['enable-location-voice'].events.click(); f.ids['enable-location-voice'].events.click(); assert.equal(f.voiceClicks,1);
  await f.ids['copy-location'].events.click(); assert.equal(f.copies[0],'https://example.test/games/laptop.html?game=thirty#ABCDE');
});

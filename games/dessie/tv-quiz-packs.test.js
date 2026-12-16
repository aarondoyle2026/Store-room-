const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const path = require('node:path');
const files = ['tv-simpsons.js','tv-friends.js','tv-big-bang.js'];
const ids = ['simpsons','friends','bbt'];
function pack(file){return require(path.join(__dirname,'../data',file));}
function questionKey(row){return row.split('|')[0].normalize('NFKC').toLowerCase().replace(/[‘’]/g,"'").replace(/[^a-z0-9']/g,'');}
function banks(registry, legacy = false){
  const html=fs.readFileSync(path.join(__dirname,'../quiz.html'),'utf8');
  const start=html.indexOf('const DECKS='), end=html.indexOf(legacy?'const TV_COMEDY_IDS=':'const SHORT=');
  const ctx={window:{SeanieTVPacks:registry}};vm.createContext(ctx);vm.runInContext(html.slice(start,end)+';this.rows=DECKS;',ctx);
  return JSON.parse(JSON.stringify(ctx.rows));
}
test('each refreshed show has enough unique standard and hard questions for a full pub quiz',()=>{
  for(const [index,file]of files.entries()){
    const data=pack(file);assert.equal(data.id,ids[index]);assert.ok(data.quiz.easy.length>=50);assert.ok(data.quiz.hard.length>=50);
    const seen=new Set();for(const row of [...data.quiz.easy,...data.quiz.hard]){const parts=row.split('|');assert.equal(parts.length,5,row);assert.ok(parts.every(s=>s.trim()),row);assert.equal(new Set(parts.slice(1).map(s=>s.normalize('NFKC').trim().toLowerCase())).size,4,row);const key=questionKey(row);assert.ok(!seen.has(key),'Duplicate question: '+parts[0]);seen.add(key);}
  }
});
test('the quiz keeps every current deck and question while adding themed questions without repeated stems',()=>{
 const registry=Object.fromEntries(files.map((file,i)=>[ids[i],pack(file)])),before=banks({},true),after=banks(registry);
 for(const old of before){const current=after.find(d=>d.id===old.id);assert.ok(current,'Existing deck retained '+old.id);if(!ids.includes(old.id))assert.deepEqual(current,old);else{assert.deepEqual(current.q.slice(0,old.q.length),old.q);assert.deepEqual(current.h.slice(0,old.h.length),old.h);assert.ok(current.q.length+current.h.length>old.q.length+old.h.length);const oldKeys=new Set([...old.q,...old.h].map(questionKey));const appended=[...current.q.slice(old.q.length),...current.h.slice(old.h.length)];assert.equal(new Set(appended.map(questionKey)).size,appended.length);assert.ok(appended.every(row=>!oldKeys.has(questionKey(row))));}}
 assert.equal(after.filter(d=>d.id==='simpsons').length,1);const simpsons=after.find(d=>d.id==='simpsons');assert.ok(simpsons.q.length>=50&&simpsons.h.length>=50);
});
test('the quiz can still open existing decks if a themed data script is unavailable',()=>{
 const before=banks({},true),after=banks({});assert.deepEqual(after,before);
});
test('the three show files register together without overwriting each other',()=>{
 const ctx={window:{}};vm.createContext(ctx);for(const file of files)vm.runInContext(fs.readFileSync(path.join(__dirname,'../data',file),'utf8'),ctx);
 assert.deepEqual(Object.keys(ctx.window.SeanieTVPacks).sort(),[...ids].sort());
 for(const id of ids){const data=ctx.window.SeanieTVPacks[id];for(const field of ['clues','heads']){assert.ok(data[field].length>=80);assert.equal(new Set(data[field].map(s=>s.trim().toLowerCase())).size,data[field].length);assert.ok(data[field].every(s=>typeof s==='string'&&s.trim()&&s.length<=60));}}
});

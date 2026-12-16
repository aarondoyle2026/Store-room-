const test = require('node:test');
const assert = require('node:assert/strict');
const fs = require('node:fs');
const vm = require('node:vm');
const shower = require('./shower');
const spoofer = require('./spoofer');
const forehead = require('./forehead');
function forbid(o, fields) { for(const name of fields)Object.defineProperty(o,name,{get(){throw Error('Private '+name)}}); return o; }
test('Shower projects the current public prompt from the same game bank and no private hand',()=>{
 const html=fs.readFileSync(require('node:path').join(__dirname,'../shower.html'),'utf8');const bank=vm.runInNewContext(html.match(/const BLACK\s*=\s*(\[[\s\S]*?\]);/)[1]);
 for(let black=0;black<bank.length;black++){const view=shower(forbid({phase:'choose',black,players:[forbid({name:'Reader'},['hand'])]},['subs','judge','last','wdeck','bdeck']));assert.equal(view.prompt,bank[black]);assert.equal(view.cards,undefined);}
});
test('Shower judging shows anonymous submissions; only a completed round names the author',()=>{
 const state={phase:'judge',round:2,black:0,czar:0,players:[{id:'p1',name:'Reader'},{id:'p2',name:'Player',hand:['PRIVATE_HAND']}],judge:['p2'],subs:{p2:['Public funny answer']}};
 const view=shower(state); assert.equal(view.cards[0].label,'Answer 1');assert.match(view.cards[0].text,/Public funny answer/);assert.ok(!JSON.stringify(view).includes('PRIVATE_HAND'));assert.ok(!JSON.stringify(view.cards).includes('p2'));
 state.phase='result';state.last={winner:'p2',all:[{id:'p2',ans:['Public funny answer']}]};const result=shower(state);assert.match(result.result.title,/Player/);assert.equal(result.cards[0].label,'Player');
});
test('Spoofer reveals the word only after the final guess has finished',()=>{
 for(const phase of ['talk','vote','verdict']){const view=spoofer(forbid({phase,guess:null,players:[{name:'Player'}]},['word','spoof','votes','guessText','result']));assert.equal(view.result,undefined);}
 const view=spoofer({phase:'verdict',guess:'wrong',word:'Public resolved word',result:'Caught!',players:[]});assert.match(view.result.text,/Public resolved word/);
});
test('Forehead shows the guesser and clock without reading the guessing word',()=>{
 const view=forehead(forbid({phase:'play',round:3,guesser:0,players:[{name:'Aaron',score:2}],ends:90000,time:60},['deck','i','log','word']));assert.equal(view.prompt,'Aaron is guessing');assert.equal(view.progress.current,3);assert.equal(view.endsAt,90000);
});

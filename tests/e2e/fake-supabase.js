/* Test-only stand-in for supabase-js used by tests/e2e: the rooms table and realtime messages are relayed
   through the test runner so a laptop and several phones can share a room without a network. */
(function(){
  var subs={}; // id -> {name, handlers}
  var nextId=1;
  window.__sbDeliver=function(subId,kind,payload){var s=subs[subId];if(!s)return;s.h.forEach(function(h){if(h.kind===kind&&(kind!=="broadcast"||h.event===payload.event))try{h.cb(kind==="broadcast"?{event:payload.event,payload:payload.payload}:payload)}catch(e){console.error(e)}})};
  function q(table){
    var st={table:table,op:"select",filters:[],data:null,cols:null,single:false};
    var api={
      select:function(c){if(st.op==="select"||st.op===null)st.op="select";st.cols=c||"*";st.ret=true;return api},
      insert:function(d){st.op="insert";st.data=d;return api},
      update:function(d){st.op="update";st.data=d;return api},
      upsert:function(d){st.op="upsert";st.data=d;return api},
      delete:function(){st.op="delete";return api},
      eq:function(k,v){st.filters.push([k,v]);return api},
      maybeSingle:function(){st.single=true;return api},
      single:function(){st.single=true;return api},
      then:function(res,rej){return window.__sb(JSON.stringify(st)).then(function(r){return JSON.parse(r)}).then(res,rej)}
    };
    return api;
  }
  function channel(name){
    var id=nextId++,ch={h:[],name:name};subs[id]=ch;
    var api={
      on:function(kind,filter,cb){ch.h.push({kind:kind,event:filter&&filter.event,filter:filter,cb:cb});return api},
      subscribe:function(cb){window.__sbSub(JSON.stringify({id:id,name:name,h:ch.h.map(function(h){return {kind:h.kind,filter:h.filter}})})).then(function(){cb&&cb("SUBSCRIBED")});return api},
      send:function(m){return window.__sbSend(JSON.stringify({id:id,name:name,msg:m})).then(function(){return "ok"})},
      track:function(){return Promise.resolve("ok")},untrack:function(){return Promise.resolve("ok")},
      presenceState:function(){return {}},
      unsubscribe:function(){delete subs[id];window.__sbUnsub(String(id));return Promise.resolve("ok")}
    };
    return api;
  }
  window.supabase={createClient:function(){return {from:q,channel:channel,removeChannel:function(c){return c&&c.unsubscribe?c.unsubscribe():Promise.resolve()},removeAllChannels:function(){return Promise.resolve()},rpc:function(){return Promise.resolve({data:null,error:null})}}}};
})();

import test from 'node:test';
import assert from 'node:assert/strict';

test('화면 이벤트 통합 · 강우, 관수, 재접속, 도시 전환, 실패와 재시도',async()=>{
 class Element {
   children=[];
   textContent='';
   append(...items){this.children.push(...items);}
   replaceChildren(...items){this.children=items;}
   setAttribute(){}
 }
 const elements=new Map();
 const get=id=>{if(!elements.has(id))elements.set(id,new Element());return elements.get(id);};
 globalThis.document={getElementById:get,querySelector:get,createElement:()=>new Element()};
 const data=new Map();
 globalThis.localStorage={getItem:k=>data.get(k)??null,setItem:(k,v)=>data.set(k,v)};
 globalThis.window={addEventListener(){}};
 const interval=globalThis.setInterval;
 globalThis.setInterval=()=>0;
 let failed=false;
 globalThis.fetch=async url=>{
   assert.ok(url.startsWith('https://api.open-meteo.com/v1/forecast?'));
   if(failed)throw Error('offline');
   const t=Math.floor(Date.now()/3600000)*3600;
   return {ok:true,json:async()=>({hourly:{time:[t],temperature_2m:[4],rain:[2],showers:[0]}})};
 };
 const settle=()=>new Promise(resolve=>setImmediate(resolve));
 const moisture=()=>get('meters').children[0].children[1].value;
 try{
   await import('./app.mjs');await settle();
   assert.match(get('forecast').textContent,/전주 4°C/);assert.equal(moisture(),58);
   await get('water').onclick();assert.equal(moisture(),76);assert.ok(get('water').disabled);
   await import('./app.mjs?reload');await settle();assert.equal(moisture(),76);
   get('city').value='서울';get('city').onchange();await settle();assert.equal(moisture(),58);
   failed=true;await get('sync').onclick();assert.match(get('forecast').textContent,/연결 실패/);assert.equal(moisture(),58);
   failed=false;await get('sync').onclick();assert.doesNotMatch(get('forecast').textContent,/실패/);
 }finally{globalThis.setInterval=interval;}
});

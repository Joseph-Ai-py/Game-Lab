import test from 'node:test';
import assert from 'node:assert/strict';
import {updateGarden} from './account.mjs';
import {seed,water} from './engine.mjs';
const account={base:'https://example.test/storage/user',token:'test-only'};
const initial=()=>({version:1,plants:{전주:seed(36000)}});
function storage(){
 let data=null,version=0;
 return async(url,{method,headers,body})=>{
   assert.equal(url,account.base+'/weather-pot/garden.json');
   if(headers.Authorization!=='Bearer test-only')return new Response(null,{status:403});
   if(method==='GET')return data===null?new Response(null,{status:404}):new Response(data,{headers:{ETag:'"'+version+'"'}});
   if(data===null?headers['If-None-Match']!=='*':headers['If-Match']!=='"'+version+'"')return new Response(null,{status:412});
   data=body;version++;return new Response(null,{status:200});
 };
}
test('두 기기에서 기존 기록 공유, 동시 물주기 중복 방지',async()=>{
 const server=storage();await updateGarden(account,initial,()=>{},server);
 const forbidden=()=>{throw Error('기존 계정 덮어쓰기');};
 await Promise.all([1,2].map(()=>updateGarden(account,forbidden,g=>water(g.plants.전주,36000),server)));
 const result=await updateGarden(account,forbidden,()=>{},server);
 assert.equal(result.plants.전주.water,68);
 assert.equal(result.plants.전주.notes.length,2);
});
test('접근 거절 시 초기화 및 저장 중단',async()=>{
 await assert.rejects(updateGarden({...account,token:'other'},initial,()=>{},storage()),/권한/);
});
test('잘못된 원격 기록 보존',async()=>{
 await assert.rejects(updateGarden(account,initial,()=>{},async()=>new Response('{"version":1,"plants":{"전주":1}}')),/형식/);
});

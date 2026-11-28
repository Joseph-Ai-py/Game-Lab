import test from 'node:test';
import assert from 'node:assert/strict';
import {seed,apply,water,samples,stage,HOUR} from './engine.mjs';
const time=100*HOUR;
const row=(t,c=20,r=0,s=0)=>({t,c,r,s});
test('강우·소나기 흡수, 같은 시간 중복 방지',()=>{
 const p=seed(time);apply(p,[row(time,15,0,2)]);assert.equal(p.water,58);
 const snapshot=structuredClone(p);apply(p,[row(time,15,0,2)]);assert.deepEqual(p,snapshot);
});
test('추위 누적 시 시듦, 따뜻하고 촉촉하면 회복',()=>{
 const p=seed(time);for(let i=0;i<12;i++)apply(p,[row(time+i*HOUR,-1,1)]);
 assert.equal(stage(p),'시든 바질');assert.equal(p.growth,0);
 for(let i=12;i<100;i++)apply(p,[row(time+i*HOUR,18,.5)]);
 assert.equal(stage(p),'풍성한 바질');assert.ok(p.water<=100 && p.health<=100);
});
test('물 주기 재접속 및 정확한 한 시간 경계',()=>{
 const p=seed(time);assert.ok(water(p,time));const q=JSON.parse(JSON.stringify(p));
 assert.equal(water(q,time+3599),false);assert.ok(water(q,time+3600));
});
test('미래·누락·오래된 날씨 제외',()=>{
 const hourly={time:[time-HOUR,time,time+HOUR],temperature_2m:[null,12,15],rain:[0,1,0],showers:[0,0,0]};
 assert.deepEqual(samples({hourly},time),[row(time,12,1)]);
 assert.throws(()=>samples({hourly},time+4*HOUR));assert.throws(()=>samples({},time));
});

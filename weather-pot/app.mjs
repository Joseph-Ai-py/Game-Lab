import {connect,session,disconnect,updateGarden} from './account.mjs';
import {HOUR,apply,water,stage,seed,samples} from './engine.mjs';
const cities={전주:[35.82,127.15],서울:[37.57,126.98],홍천:[37.70,127.89],부산:[35.18,129.08],제주:[33.50,126.53]};
const $=id=>document.getElementById(id);
const now=()=>Math.floor(Date.now()/1000);
const prefix='window-garden.v1.';
const memory=new Map();
let city='전주', request=0, status='';
try { const previous=localStorage.getItem(prefix+'city'); if(Object.hasOwn(cities,previous)) city=previous; } catch {}
$('city').value=city;
function guest(place) {
  try {
    const p=JSON.parse(localStorage.getItem(prefix+place));
    if(p && ['water','health','growth','last','watered'].every(k=>Number.isFinite(p[k])) && Array.isArray(p.notes)) return p;
  } catch {}
  if(!memory.has(place)) memory.set(place,seed(now()));
  return memory.get(place);
}
let account=null, garden=null, queue=Promise.resolve();
function load(place){
  return account ? garden?.plants[place] ?? seed(now()) : guest(place);
}
function initialGarden(){
  const plants={};
  if(account.migrate){
    for(const place of Object.keys(cities)){
      const raw=localStorage.getItem(prefix+place);
      if(raw) plants[place]=guest(place);
    }
  }
  return {version:1,plants};
}
function cloud(edit){
  const task=queue.then(async()=>{
    garden=await updateGarden(account,initialGarden,edit);
    // Retire a guest copy only after the server has confirmed identical content.
    if(account.migrate){
      for(const [place,plant] of Object.entries(garden.plants)){
        if(localStorage.getItem(prefix+place)===JSON.stringify(plant)){
          localStorage.removeItem(prefix+place);
          memory.delete(place);
        }
      }
      account.migrate=false;
    }
    $('account-status').textContent=account.address+' · 계정에 저장됨';
    draw();
  });
  queue=task.catch(e=>{$('account-status').textContent=account.address+' · '+e.message;});
  return task;
}
async function change(place,fn) {
  if(account){
    return cloud(g=>{
      const p=g.plants[place] ?? seed(now());
      fn(p);g.plants[place]=p;
    });
  }
  function write(){
    const p=load(place);
    fn(p);
    memory.set(place,p);
    try { localStorage.setItem(prefix+place,JSON.stringify(p)); }
    catch { $('error').textContent='브라우저 저장이 차단되어 이번 접속 동안만 기록합니다.'; }
  }
  if(navigator.locks) await navigator.locks.request(prefix+place,write); else write();
}
function draw(){
  const p=load(city);
  $('stage').textContent=stage(p);
  document.querySelector('.scene').className='scene '+(p.health<35?'wilt':p.growth>=24?'lush':'');
  $('tip').textContent=p.health<35?'잎이 처졌어요. 흙을 촉촉하게 유지하면 따뜻한 시간에 회복해요.':p.water<25?'흙이 말라가요. 물을 조금 주세요.':'창가에서 다음 시간의 날씨를 기다리고 있어요.';
  $('meters').replaceChildren();
  for(const [name,value] of [['흙 수분',p.water],['건강',p.health],['성장',Math.min(100,p.growth/72*100)]]){
    const row=document.createElement('div'); row.className='row';
    const label=document.createElement('span'),bar=document.createElement('progress'),num=document.createElement('strong');
    label.textContent=name; bar.max=100; bar.value=value; bar.setAttribute('aria-label',name); num.textContent=Math.round(value)+'%';
    row.append(label,bar,num); $('meters').append(row);
  }
  const minutes=Math.ceil((p.watered+HOUR-now())/60);
  $('water').disabled=(account && !garden) || minutes>0 || p.water>=95;
  $('care').textContent=minutes>0?'다음 물 주기까지 '+minutes+'분':p.water>=95?'흙에 물이 충분해요.':'물을 주면 수분이 18만큼 올라요.';
  $('forecast').textContent=[p.weather?.label,status].filter(Boolean).join(' · ');
  $('notes').replaceChildren(...p.notes.map(n=>{const li=document.createElement('li'); li.textContent=n;return li;}));
}
async function sync(){
  if(account){try{await cloud(()=>{});}catch{return;}}
  const id=++request,place=city,[latitude,longitude]=cities[place];
  $('sync').disabled=true;status='날씨 확인 중…';draw();
  try {
    const query=new URLSearchParams({latitude,longitude,hourly:'temperature_2m,rain,showers',past_days:7,forecast_days:2,timeformat:'unixtime'});
    const res=await fetch('https://api.open-meteo.com/v1/forecast?'+query,{signal:AbortSignal.timeout(12000)});
    if(!res.ok) throw Error('조회 실패');
    const rows=samples(await res.json(),now()),last=rows.at(-1);
    if(id!==request) return;
    await change(place,p=>{
      apply(p,rows);
      const time=new Date(last.t*1000).toLocaleString('ko-KR',{timeZone:'Asia/Seoul',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hour12:false});
      p.weather={label:place+' '+last.c+'°C · 강우 '+(last.r+last.s).toFixed(1)+'mm · '+time+' 기준'};
    });
    if(id===request) status='';
  } catch { if(id===request) status=account?'갱신 실패. 계정 연결과 네트워크를 확인하세요.':'날씨 연결 실패. 다시 갱신해 주세요.'; }
  finally { if(id===request){$('sync').disabled=false;draw();} }
}
$('city').onchange=()=>{city=$('city').value;try{localStorage.setItem(prefix+'city',city);}catch{}sync();};
$('water').onclick=async()=>{try{await change(city,p=>water(p,now()));}catch{}draw();};
$('sync').onclick=sync;
window.addEventListener('storage',draw);
if(typeof location!=='undefined'){
  try{account=session();}catch(e){$('account-status').textContent=e.message;}
  $('login-form').hidden=Boolean(account);
  $('logout').hidden=!account;
  $('logout').onclick=disconnect;
  if(account)$('account-status').textContent=account.address+' · 기록 불러오는 중';
  $('login-form').onsubmit=async event=>{
    event.preventDefault();
    try{await connect($('username').value,$('migrate').checked);}
    catch(e){$('account-status').textContent='연결 실패 · '+e.message;}
  };
  window.addEventListener('focus',()=>{if(account)cloud(()=>{}).catch(()=>{});});
}
setInterval(draw,60000);
setInterval(sync,15*60000);
sync();

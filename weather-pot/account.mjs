const key='window-garden.account.';
const oauth='http://tools.ietf.org/html/rfc6749#section-4.2';
export async function connect(name, migrate) {
  const user=name.trim().toLowerCase().replace(/@5apps\.com$/,'');
  if(!/^[a-z0-9][a-z0-9_-]{0,63}$/.test(user)) throw Error('5apps 사용자 이름을 입력해 주세요.');
  const address=user+'@5apps.com';
  const res=await fetch('https://5apps.com/.well-known/webfinger?resource='+encodeURIComponent('acct:'+address),{signal:AbortSignal.timeout(15000)});
  if(!res.ok) throw Error('5apps Storage 계정을 찾지 못했습니다.');
  const link=(await res.json()).links?.find(link=>link.properties?.[oauth] && link.href);
  if(!link) throw Error('5apps에서 Storage를 활성화한 뒤 다시 연결하세요.');
  const auth=new URL(link.properties[oauth]),base=new URL(link.href);
  if([auth,base].some(url=>url.protocol!=='https:')) throw Error('저장소 주소를 확인할 수 없습니다.');
  const state=crypto.randomUUID();
  sessionStorage.setItem(key+'pending',JSON.stringify({address,base:base.href,state,migrate,at:Date.now()}));
  const redirect=location.origin+location.pathname;
  for(const [k,v] of Object.entries({redirect_uri:redirect,scope:'weather-pot:rw',client_id:location.origin,response_type:'token',state}))auth.searchParams.set(k,v);
  location.assign(auth);
}
export function session(){
  const args=new URLSearchParams(location.hash.slice(1));
  if(args.has('access_token') || args.has('error')){
    history.replaceState(null,'',location.pathname+location.search);
    const pending=JSON.parse(sessionStorage.getItem(key+'pending'));
    sessionStorage.removeItem(key+'pending');
    if(!pending || pending.state!==args.get('state') || Date.now()-pending.at>1800000 || !args.get('access_token')) throw Error('계정 연결이 취소되었거나 만료됐어요. 다시 연결해 주세요.');
    const {address,base,migrate}=pending;
    sessionStorage.setItem(key+'session',JSON.stringify({address,base,migrate,token:args.get('access_token')}));
  }
  return JSON.parse(sessionStorage.getItem(key+'session'));
}
export function disconnect(){sessionStorage.removeItem(key+'session');sessionStorage.removeItem(key+'pending');location.reload();}
export async function updateGarden(account, initial, edit, transport=fetch){
  const url=account.base.replace(/\/$/,'')+'/weather-pot/garden.json';
  const send=(method,headers={},body)=>transport(url,{method,body,headers:{Authorization:'Bearer '+account.token,...headers},cache:'no-store',redirect:'error',signal:AbortSignal.timeout(12000)});
  for(let attempt=0;attempt<4;attempt++){
    const response=await send('GET');
    if(response.status===401 || response.status===403) throw Error('계정 권한이 만료됐어요. 연결을 해제하고 다시 로그인하세요.');
    const fresh=response.status===404;
    if(!fresh && !response.ok)throw Error('계정 기록을 불러오지 못했습니다.');
    const garden=fresh?initial():await response.json();
    if(garden?.version!==1 || !garden.plants || typeof garden.plants!=='object' || Array.isArray(garden.plants) || !Object.values(garden.plants).every(p=>p && ['water','health','growth','last','watered'].every(k=>Number.isFinite(p[k])) && Array.isArray(p.notes)))throw Error('기존 계정 기록의 형식을 확인해 주세요.');
    const before=JSON.stringify(garden);
    edit(garden);
    const after=JSON.stringify(garden);
    if(!fresh && before===after)return garden;
    const tag=response.headers.get('ETag');
    if(!fresh && !tag)throw Error('저장 버전을 확인하지 못했습니다.');
    const result=await send('PUT',{'Content-Type':'application/json',...(fresh?{'If-None-Match':'*'}:{'If-Match':tag})},after);
    if(result.status===412)continue;
    if(!result.ok)throw Error('계정 저장 실패. 다시 시도해 주세요.');
    return garden;
  }
  throw Error('다른 기기가 저장 중이에요. 다시 시도해 주세요.');
}

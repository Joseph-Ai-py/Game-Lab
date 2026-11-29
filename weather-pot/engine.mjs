export const HOUR = 3600;
const bound = n => Math.min(100, Math.max(0, n));
export function seed(now) {
  return {water:50, health:75, growth:0, last:Math.floor(now/HOUR)*HOUR-HOUR, watered:-1, notes:['바질 모종을 심었어요.']};
}
export function stage(p) {
  return p.health < 35 ? '시든 바질' : p.growth >= 72 ? '풍성한 바질' : p.growth >= 24 ? '자라는 바질' : '어린 바질';
}
export function record(p, note) {
  p.notes = [note, ...p.notes].slice(0,8);
}
export function water(p, now) {
  if (now-p.watered < HOUR && p.watered >= 0 || p.water >= 95) return false;
  p.water=bound(p.water+18);
  p.watered=now;
  record(p,'직접 물을 주었어요.');
  return true;
}
export function samples(data, now) {
  const h=data?.hourly;
  const keys=['temperature_2m','rain','showers'];
  if (!Array.isArray(h?.time) || !keys.every(k => Array.isArray(h[k]) && h[k].length===h.time.length)) throw Error('형식 오류');
  const rows=h.time.map((t,i)=>({t,c:h.temperature_2m[i],r:h.rain[i],s:h.showers[i]}))
    .filter(row=>Object.values(row).every(Number.isFinite) && row.r>=0 && row.s>=0 && row.t<=now)
    .sort((a,b)=>a.t-b.t);
  if (!rows.length || now-rows.at(-1).t >= 2*HOUR) throw Error('최신 자료 없음');
  return rows;
}
export function apply(p, rows) {
  let count=0, wet=0, cold=0;
  for (const {t,c,r,s} of rows) {
    if (t<=p.last) continue;
    const rain=r+s;
    p.water=bound(p.water+(rain>0?Math.max(2,Math.min(18,rain*4)) : c>25?-2:-1));
    const stress=c<5 || p.water<15;
    p.health=bound(p.health+(stress?-4:1));
    if (!stress && p.health>=35) p.growth++;
    wet+=Number(rain>0); cold+=Number(c<5);
    p.last=t; count++;
  }
  if (count) record(p,[count+'시간의 날씨 반영',wet?'빗물 흡수 '+wet+'시간':'',cold?'추위 '+cold+'시간':''].filter(Boolean).join(' · '));
}

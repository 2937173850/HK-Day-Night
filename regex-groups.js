import { themeSlots } from './slots.js';
import { fits } from './plan.js';
import { needsRefresh } from './viewport.js';
export function regexGroups(b){return Object.fromEntries(themeSlots(b).map(s=>[s.id,s.regex]));}
export function refKey(r){return JSON.stringify([r.scope,r.id]);}
export function validateGroups(groups,lists,allowScoped){
 for(const mode of Object.keys(groups)){
  const seen=new Set();
  for(const r of groups[mode]){
   if(!r||!['global','scoped'].includes(r.scope)||typeof r.id!=='string'||!r.id)throw Error('正则绑定无效，请删除后重新选择');
   const key=refKey(r);if(seen.has(key))throw Error('同组正则重复绑定');seen.add(key);
   if(r.scope==='scoped'&&!allowScoped)throw Error('请先在酒馆允许该角色的局部正则');
   if((lists[r.scope]??[]).filter(s=>s.id===r.id).length!==1)throw Error('绑定的正则已删除、移动范围或 ID 重复，请在修改中重新选择');
  }
 }
}
export function planGroups(groups,lists,mode){
 if(!Object.hasOwn(groups,mode))throw Error('未知主题组');
 const all=new Set(Object.values(groups).flat().map(refKey)),wanted=new Set(groups[mode].map(refKey));
 return ['scoped','global'].map(scope=>{
  const old=lists[scope]??[],changed=[];
  const next=old.map(s=>{const key=refKey({scope,id:s.id});if(!all.has(key)||!!s.disabled===!wanted.has(key))return s;
   changed.push(s);return {...s,disabled:!wanted.has(key)};});
  return {scope,old,next,changed};
 }).filter(p=>p.changed.length);
}
export function legacyAdapter(b,lists){
 if(!b)return null;const slots=themeSlots(b);if(slots.length!==2)return null;const g={day:slots[0].regex,night:slots[1].regex},all=[...g.day,...g.night];
 if(g.day.length!==4||g.night.length!==4||new Set(all.map(refKey)).size!==8||!all.every(r=>r.scope===all[0].scope))return null;
 const scope=all[0].scope,ordered={day:[],night:[]};
 for(const m of ['day','night'])for(let i=0;i<4;i++){
  const found=g[m].filter(r=>(lists[scope]??[]).some(s=>s.id===r.id&&fits(s,i)));
  if(found.length!==1)return null;ordered[m].push(found[0].id);
 }
 if(new Set([...ordered.day,...ordered.night]).size!==8)return null;
 return {avatar:b.avatar,scope,...ordered,modeIds:{day:slots[0].id,night:slots[1].id}};
}
export function refreshSpec(plans,legacy,previousLegacy,saveBinding){
 const changed=plans.flatMap(p=>p.changed).filter(s=>s.markdownOnly);
 const placement=new Set(changed.flatMap(s=>s.placement??[]));
 // Only the exact legacy set is eligible for tag-limited optimization.
 if(legacy&&(!saveBinding||!previousLegacy||previousLegacy.scope===legacy.scope))return {tags:changed.length>0||saveBinding,placements:[],reasoning:false};
 return {tags:!!previousLegacy&&saveBinding,placements:[...placement].filter(p=>[1,2,3].includes(p)),reasoning:placement.has(6)};
}
export function bodyAffected(m,spec,tags){
 if(!m)return false;
 if(spec.tags&&needsRefresh(m,tags))return true;
 const p=m.is_user?1:m.extra?.type==='narrator'?3:2;
 return (!m.is_system||m.extra?.type==='narrator')&&spec.placements.includes(p);
}
export function restoreFlags(current,changed){
 for(const old of changed)if(current.filter(s=>s.id===old.id).length!==1)throw Error('原正则已删除或重复，无法恢复');
 const map=new Map(changed.map(s=>[s.id,s.disabled]));
 return current.map(s=>map.has(s.id)?{...s,disabled:map.get(s.id)}:s);
}

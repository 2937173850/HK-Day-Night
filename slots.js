export function cleanAlias(value){return Array.from(String(value??'').replace(/[\u0000-\u001f\u007f]/g,' ').trim()).slice(0,24).join('');}
export function slotLabel(slot,index){const name=cleanAlias(slot?.alias);return name?'主题 '+(index+1)+' · '+name:'主题 '+(index+1);}
export function themeSlots(b){
 if(Array.isArray(b?.slots))return b.slots.map(s=>({id:s.id,theme:s.theme,alias:cleanAlias(s.alias),regex:Array.isArray(s.regex)?s.regex.map(r=>({...r})):[]}));
 if(!b?.dayTheme&&!b?.nightTheme)return [];
 const old=b.regexGroups,scope=b.scope;
 return ['day','night'].map(m=>({id:m,theme:b[m+'Theme']??'',regex:Array.isArray(old?.[m])?old[m].map(r=>({...r})):['global','scoped'].includes(scope)?(b[m]??[]).map(id=>({scope,id})):[]}));
}
export function validateSlots(slots,names){
 if(!slots.length)throw Error('至少保留一套主题');
 const ids=new Set(),used=new Set(),known=new Set(names);
 for(const s of slots){
  if(typeof s.id!=='string'||!s.id||ids.has(s.id))throw Error('主题组标识重复或无效');
  ids.add(s.id);
  if(!known.has(s.theme)||!s.theme)throw Error('请选择已导入的有效主题');
  if(used.has(s.theme))throw Error('同一角色的主题不能重复选择');
  used.add(s.theme);
 }
}
export function nextMode(binding,active,lastMode){
 const slots=themeSlots(binding);
 if(!slots.length)return null;
 const i=slots.findIndex(s=>s.theme===active);
 if(i>=0)return slots[(i+1)%slots.length].id;
 return slots.find(s=>s.id===lastMode)?.id??slots[0].id;
}
export function selectedMode(slots,active,lastMode){
 return slots.find(s=>s.theme===active)?.id??slots.find(s=>s.id===lastMode)?.id??slots[0]?.id??'';
}

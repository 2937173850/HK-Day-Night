export const tags=["LJ_TOP","LJ_BOTTOM1","LJ_BOTTOM2","LJ_THEATER"];
export function fits(s,i){return !!s?.id&&s.markdownOnly===true&&!s.promptOnly&&String(s.findRegex).includes('<'+tags[i]+'>')&&Array.isArray(s.placement)&&s.placement.length===1&&s.placement[0]===2;}
export function plan(scripts,binding,mode){
 if(!['day','night'].includes(mode))throw Error('未知模式');
 const ids=[...binding.day,...binding.night];
 if(ids.length!==8||ids.some(x=>!x)||new Set(ids).size!==8)throw Error('必须绑定八份不同的正则');
 ids.forEach((id,i)=>{const found=scripts.filter(s=>s.id===id);if(found.length!==1||!fits(found[0],i%4))throw Error('正则缺失、重复或类型不符，请重新绑定');});
 const wanted=new Set(binding[mode]);
 return scripts.map(s=>ids.includes(s.id)?{...s,disabled:!wanted.has(s.id)}:s);
}
export function rebindPlan(scripts,binding,mode,previous){
 const next=plan(scripts,binding,mode);
 if(!previous||previous.avatar!==binding.avatar||previous.scope!==binding.scope)return next;
 const keep=new Set([...binding.day,...binding.night]),retire=new Set();
 for(const m of ['day','night'])for(let i=0;i<4;i++){const id=previous[m]?.[i];if(!id||keep.has(id))continue;const found=scripts.filter(s=>s.id===id);if(found.length===1&&fits(found[0],i))retire.add(id);}
 return next.map(s=>retire.has(s.id)?{...s,disabled:true}:s);
}

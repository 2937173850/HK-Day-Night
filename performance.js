export function makeThemeReader(load,clock=()=>Date.now(),ttl=20000){
 let snapshot=null;
 return {
  clear(){snapshot=null;},
  async read(names){
   const key=JSON.stringify([...new Set(names)].sort());
   if(snapshot?.key===key&&clock()<snapshot.until)return snapshot.data;
   const all=await load();
   const wanted=new Set(names),data=all.filter(t=>wanted.has(t?.name));
   snapshot={key,data,until:clock()+ttl};
   return data;
  }
 };
}
export function regexStateMatches(current,next){
 if(current.length!==next.length)return false;
 const byId=new Map(),seen=new Set();
 for(const s of current){if(byId.has(s.id))return false;byId.set(s.id,s);}
 for(const s of next){if(seen.has(s.id)||!byId.has(s.id)||!!byId.get(s.id).disabled!==!!s.disabled)return false;seen.add(s.id);}
 return true;
}
export function sameBoundSources(compiled,b,byId){
 if(!compiled||compiled.avatar!==b.avatar||compiled.scope!==b.scope)return false;
 return compiled.entries.length===8&&compiled.entries.every((e,i)=>e.id===(i<4?b.day[i]:b.night[i-4])&&byId.get(e.id)?.replaceString===e.source);
}

import { sameBoundSources } from './performance.js';
const roots=[".ljhk.ljhk-top",".ljhk.ljhk-one",".ljhk.ljhk-two",".ljth"];
export function staticStyle(script,slot){
 const text=String(script?.replaceString??'');
 const m=text.match(/^\s*(<style>([\s\S]+?)<\/style>)/i);
 if(!m||!m[2].trim().startsWith(roots[slot])||/\$(?:\d+|&|`|')|\{\{/.test(m[2]))return null;
 return {raw:m[1],css:m[2]};
}
export function modeFor(scripts,b){
 if(!b||!Array.isArray(b.day)||!Array.isArray(b.night))return null;
 const ids=[...b.day,...b.night];
 if(ids.length!==8||new Set(ids).size!==8)return null;
 const lookup=new Map(scripts.map(s=>[s.id,s]));
 if(ids.some(id=>!lookup.has(id)))return null;
 for(const mode of ['day','night'])if(b[mode].every(id=>!lookup.get(id).disabled)&&b[mode==='day'?'night':'day'].every(id=>lookup.get(id).disabled))return mode;
 return null;
}
export function stripKnownStyles(text,raw){
 for(const s of raw)if(text.includes(s))text=text.replaceAll(s,'');
 return text;
}
export function makeSharedStyles({avatar,scripts,encode,decode}){
 let profile=null,node=null,compiled=null;
 const known=new Set(),normalize=s=>String(s??'').replace(/\r\n?/g,'\n').trim();
 function clear(){node?.remove();node=null;profile=null;compiled=null;known.clear();}
 function converted(raw,prefix){
  const output=decode(encode(raw),{prefix});
  const match=String(output).match(/^<style>([\s\S]*)<\/style>$/i);
  if(!match||!match[1].trim())throw Error('状态栏样式无法通过酒馆的原生 CSS 解析');
  return match[1];
 }
 function purge(){
  if(!profile||avatar()!==profile.avatar)return 0;
  let count=0;
  for(const s of document.querySelectorAll('#chat .mes_text style, #chat > .style-pins style')){
   if(known.has(normalize(s.textContent))){s.remove();count++;}
  }
  return count;
 }
 function install(b,mode,{purgeExisting=true}={}){
  if(!b||avatar()!==b.avatar){clear();return false;}
  const list=scripts(b.scope),byId=new Map(list.map(s=>[s.id,s]));
  if(modeFor(list,b)!==mode){clear();return false;}
  try{
   if(!sameBoundSources(compiled,b,byId)){
    const entries=[];
    for(const m of ['day','night'])for(let i=0;i<4;i++){
     const id=b[m][i],script=byId.get(id),parsed=staticStyle(script,i);
     if(!parsed){clear();return false;}
     entries.push({id,mode:m,source:script.replaceString,...parsed});
    }
    const original=entries.map(e=>normalize(converted(e.raw,'.mes_text ')));
    const cssByMode={};
    for(const m of ['day','night'])cssByMode[m]=entries.filter(e=>e.mode===m).map(e=>converted(e.raw,'#chat .mes_text ')).join('\n');
    compiled={avatar:b.avatar,scope:b.scope,entries,original,cssByMode};
   }
   const {entries,original,cssByMode}=compiled;
   const active=entries.filter(e=>e.mode===mode);
   const css=cssByMode[mode];
   if(!node?.isConnected){node=document.createElement('style');node.id='hkd-shared-status-css';document.head.append(node);}
   if(node.textContent!==css)node.textContent=css;
   if(!node.sheet)throw Error('共享样式节点不可用');
   // Keep recognized CSS from the preceding binding for stale rendered rows.
   for(const text of original)known.add(text);
   profile={avatar:b.avatar,scope:b.scope,binding:b,mode,entries,raw:active.map(e=>e.raw)};
   if(purgeExisting)purge();return true;
  }catch(e){console.warn('[港島日月] 共享样式回退到原生渲染',e);clear();return false;}
 }
 function valid(){
  if(!profile||!node?.isConnected||avatar()!==profile.avatar)return false;
  const list=scripts(profile.scope),map=new Map(list.map(s=>[s.id,s]));
  return modeFor(list,profile.binding)===profile.mode&&profile.entries.every(e=>map.get(e.id)?.replaceString===e.source);
 }
 function hook(text,meta){
  if(!profile)return text;
  if(!valid()){clear();return text;}
  if(meta?.isUser||meta?.isSystem||meta?.isReasoning||meta?.is_user||meta?.is_system||meta?.isReasoning)return text;
  return stripKnownStyles(text,profile.raw);
 }
 return {install,purge,clear,hook};
}

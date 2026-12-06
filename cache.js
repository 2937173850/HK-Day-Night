import { themeSlots } from './slots.js';
export function mergeCache(base,updates){
 const map=new Map();
 for(const item of [...(Array.isArray(base)?base:[]),...(Array.isArray(updates)?updates:[])]){
  if(typeof item?.name==='string'&&item.name&&typeof item.custom_css==='string')map.set(item.name,item);
 }
 return [...map.values()];
}
export function getCache(c){
 if(Array.isArray(c.themeCache))return mergeCache([],c.themeCache);
 // Older profiles are saved in chronological order; most recently saved wins for a name.
 return mergeCache(c.localThemes,(Array.isArray(c.profiles)?c.profiles:[]).flatMap(p=>Array.isArray(p?.localThemes)?p.localThemes:[]));
}
export function withoutCache(cache,name){return cache.filter(t=>t.name!==name);}
export function referencingProfiles(profiles,name){return profiles.filter(p=>themeSlots(p?.binding).some(s=>s.theme===name)).length;}

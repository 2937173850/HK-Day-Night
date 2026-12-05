export function needsRefresh(m,tags){if(!m||m.is_user||m.is_system)return false;const text=String(m.extra?.display_text||'')+'\n'+String(m.mes||'');return tags.some(tag=>text.includes('<'+tag+'>'));}
export function viewportTarget({atTop,atBottom,oldTop,anchorOffset,newAnchorTop,currentTop,viewportTop,maxScroll}){
 const desired=atTop?0:atBottom?maxScroll:Number.isFinite(newAnchorTop)&&Number.isFinite(anchorOffset)?currentTop+newAnchorTop-viewportTop-anchorOffset:oldTop;
 return Math.max(0,Math.min(maxScroll,desired));
}

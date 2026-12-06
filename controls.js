export function parseRgb(value){
 const m=String(value??'').match(/^rgba?\(\s*([\d.]+)\s*[, ]\s*([\d.]+)\s*[, ]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+))?\s*\)$/i);
 if(!m)return null;
 return [Number(m[1]),Number(m[2]),Number(m[3]),m[4]===undefined?1:Number(m[4])];
}
export function composite(fg,bg){
 const a=fg[3]+bg[3]*(1-fg[3]);
 return a?[0,1,2].map(i=>(fg[i]*fg[3]+bg[i]*bg[3]*(1-fg[3]))/a).concat(a):[0,0,0,0];
}
export function luminance(rgb){
 return [0.2126,0.7152,0.0722].reduce((sum,w,i)=>{const v=Math.max(0,Math.min(255,rgb[i]))/255;return sum+w*(v<=0.04045?v/12.92:((v+0.055)/1.055)**2.4);},0);
}
export function contrast(fg,bg){
 const a=luminance(composite(fg,bg)),b=luminance(bg);
 return (Math.max(a,b)+0.05)/(Math.min(a,b)+0.05);
}
export function chooseInk(bg){
 return contrast([32,38,43,1],bg)>=contrast([245,247,249,1],bg)?'#20262b':'#f5f7f9';
}
export function controlUsable(button,icon,doc=globalThis.document,win=globalThis.window){
 if(!button?.isConnected||button.hidden||!icon?.isConnected)return false;
 const r=button.getBoundingClientRect(),ir=icon.getBoundingClientRect();
 if(r.width<12||r.height<12||ir.width<7||ir.height<7||r.right<=0||r.left>=win.innerWidth||r.bottom<=0||r.top>=win.innerHeight)return false;
 let opacity=1,backgrounds=[];
 for(let node=icon;node&&node.nodeType===1;node=node.parentElement){
  const c=win.getComputedStyle(node);
  if(c.display==='none'||c.visibility==='hidden'||c.visibility==='collapse'||c.contentVisibility==='hidden')return false;
  const o=Number(c.opacity);if(Number.isFinite(o))opacity*=o;
  const bg=parseRgb(c.backgroundColor);if(bg&&bg[3]>0)backgrounds.push(bg);
 }
 if(opacity<0.48)return false;
 const pointX=Math.max(0,Math.min(win.innerWidth-1,ir.left+ir.width/2)),pointY=Math.max(0,Math.min(win.innerHeight-1,ir.top+ir.height/2));
 const hit=doc.elementFromPoint(pointX,pointY);
 // Do not mistake a modal or another intentional overlay for theme CSS.
 if(hit&&!button.contains(hit)&&!hit.closest?.('dialog,[role="dialog"],.popup,.drawer-content'))return false;
 const fg=parseRgb(win.getComputedStyle(icon).color);
 let bg=[0,0,0,0];
 for(const b of backgrounds.reverse())bg=composite(b,bg);
 if(fg&&bg[3]>.95){
  const effective=[fg[0],fg[1],fg[2],fg[3]*opacity];
  if(contrast(effective,bg)<2.7)return false;
 }else if(fg&&fg[3]*opacity<.48)return false;
 return true;
}

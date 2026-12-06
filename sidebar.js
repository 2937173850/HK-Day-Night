import { themeSlots, slotLabel } from './slots.js';
export function sidebarState({avatar,profile,active,busy}){
 const slots=themeSlots(profile?.binding);
 return {show:!!avatar&&profile?.sidebarEnabled===true&&slots.length>1,avatar,disabled:!!busy,items:slots.map((s,i)=>({id:s.id,label:slotLabel(s,i),theme:s.theme,active:s.theme===active}))};
}
export function clamp(n,min,max){return Math.max(min,Math.min(Math.max(min,max),n));}
export function viewportBox(win,doc){const v=win.visualViewport;return {left:Number(v?.offsetLeft)||0,top:Number(v?.offsetTop)||0,width:Number(v?.width)||doc.documentElement.clientWidth||win.innerWidth||320,height:Number(v?.height)||doc.documentElement.clientHeight||win.innerHeight||480};}
export function readPosition(raw){try{const p=JSON.parse(raw);if(p&&Number.isFinite(p.x)&&Number.isFinite(p.y))return {x:clamp(p.x,0,1),y:clamp(p.y,0,1)};}catch{}return {x:0,y:.46};}
export function tabPosition(v,p,w=30,h=44){return {left:v.left+6+clamp(p.x,0,1)*Math.max(0,v.width-w-12),top:v.top+6+clamp(p.y,0,1)*Math.max(0,v.height-h-12)};}
export function relativePosition(v,x,y,w=30,h=44){return {x:clamp((x-v.left-6)/Math.max(1,v.width-w-12),0,1),y:clamp((y-v.top-6)/Math.max(1,v.height-h-12),0,1)};}
export function panelPosition(v,tab,w,h){const rightSpace=v.left+v.width-tab.right-12,leftSpace=tab.left-v.left-12,right=rightSpace>=w||rightSpace>=leftSpace;return {left:clamp(right?tab.right+6:tab.left-6-w,v.left+6,v.left+v.width-w-6),top:clamp(tab.top+(tab.height-h)/2,v.top+6,v.top+v.height-h-6)};}
export function createSidebar(doc,onChoose){
 const win=doc.defaultView??window,storageKey='hkd-sidebar-position-v2';
 let host=null,tab=null,panel=null,list=null,open=false,lastAvatar=null,lastKey=null,frame=0,gesture=null,swallowClick=false,swallowTimer=0;
 let position;try{position=readPosition(win.localStorage.getItem(storageKey));}catch{position=readPosition(null);}
 const css=`
 :host{all:initial;color-scheme:light;display:block}
 *,*::before,*::after{box-sizing:border-box}
 .shell{font:12px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#26313e;direction:ltr}
 button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
 button:focus-visible{outline:2px solid #507498;outline-offset:-2px}
 .tab{display:grid;place-items:center;width:30px;min-width:30px;height:44px;padding:0;background:#f5f7f9;border:1px solid #8293a3;border-radius:7px;box-shadow:1px 2px 7px #0002;touch-action:none;-webkit-touch-callout:none}
 .tab.dragging{cursor:grabbing;outline:2px solid #507498;outline-offset:1px}
 .tab svg{width:16px;height:16px;pointer-events:none}
 .panel{position:absolute;width:190px;max-height:340px;overflow:auto;overscroll-behavior:contain;background:#f5f7f9;border:1px solid #8293a3;border-radius:8px;padding:7px;box-shadow:0 4px 16px #0003}
 .panel[hidden]{display:none}
 .head{display:flex;justify-content:space-between;align-items:center;gap:5px;padding:2px 2px 6px;border-bottom:1px solid #c3cbd3;font-size:12px;font-weight:650}
 .close{width:30px;height:28px;background:transparent;border:0;font-size:20px;line-height:1}
 .list{display:grid;gap:4px;margin-top:6px}
 .item{display:flex;align-items:center;text-align:left;gap:6px;min-height:36px;width:100%;padding:6px 7px;border:1px solid transparent;border-radius:5px;background:#e7edf2}
 .item[aria-current="true"]{background:#d4e2ed;border-color:#5d7d9b;font-weight:650}
 .item:disabled{opacity:.55;cursor:wait}
 .label{flex:1;min-width:0;overflow-wrap:anywhere}
 .mark{width:14px;text-align:center;flex:none}
 @media(prefers-color-scheme:dark){:host{color-scheme:dark}.shell{color:#e2e9f0}.tab,.panel{background:#263443;border-color:#8395a7}.head{border-color:#586979}.item{background:#344658}.item[aria-current="true"]{background:#435e75;border-color:#a8c0d6}.close{color:inherit}}
 `;
 const persist=()=>{try{win.localStorage.setItem(storageKey,JSON.stringify(position));}catch{}};
 function place(){
  if(!host?.isConnected)return;
  const v=viewportBox(win,doc),p=tabPosition(v,position);
  host.style.setProperty('left',p.left+'px','important');host.style.setProperty('top',p.top+'px','important');
  const actual=tab.getBoundingClientRect();
  if(Math.abs(actual.left-p.left)>1)host.style.setProperty('left',(p.left+(p.left-actual.left))+'px','important');
  if(Math.abs(actual.top-p.top)>1)host.style.setProperty('top',(p.top+(p.top-actual.top))+'px','important');
  if(!open)return;
  const r=tab.getBoundingClientRect();
  panel.style.width=Math.max(80,Math.min(190,v.width-12))+'px';
  panel.style.maxHeight=Math.max(60,Math.min(340,v.height*.52,v.height-12))+'px';
  const pr=panel.getBoundingClientRect(),q=panelPosition(v,r,pr.width,pr.height);
  panel.style.left=(q.left-r.left)+'px';panel.style.top=(q.top-r.top)+'px';
 }
 function schedulePlace(){if(!host||frame)return;frame=win.requestAnimationFrame(()=>{frame=0;place();});}
 function finishGesture(e,cancel=false){
  if(!gesture||e&&e.pointerId!==gesture.id)return;
  const g=gesture;gesture=null;win.clearTimeout(g.timer);tab?.classList.remove('dragging');
  if(g.dragging)persist();
  if(g.dragging||g.moved||cancel){swallowClick=true;win.clearTimeout(swallowTimer);swallowTimer=win.setTimeout(()=>{swallowClick=false;},500);}
  try{if(tab?.hasPointerCapture(g.id))tab.releasePointerCapture(g.id);}catch{}
 }
 function setOpen(value,focus=false){
  open=!!value;if(!panel)return;
  panel.hidden=!open;tab.setAttribute('aria-expanded',String(open));schedulePlace();
  if(focus)(open?list.querySelector('button:not(:disabled)')??tab:tab).focus({preventScroll:true});
 }
 function remove(){
  finishGesture(null,true);if(frame)win.cancelAnimationFrame(frame);frame=0;win.clearTimeout(swallowTimer);swallowClick=false;
  win.removeEventListener('resize',schedulePlace);win.visualViewport?.removeEventListener('resize',schedulePlace);win.visualViewport?.removeEventListener('scroll',schedulePlace);
  host?.remove();host=tab=panel=list=null;open=false;lastKey=null;lastAvatar=null;
 }
 function mount(){
  for(const old of doc.querySelectorAll('hkd-theme-sidebar'))old.remove();
  host=doc.createElement('hkd-theme-sidebar');
  const props={position:'fixed',left:'6px',right:'auto',top:'0px',bottom:'auto',display:'block',width:'30px',height:'44px',margin:'0',padding:'0',border:'0',background:'transparent',opacity:'1',visibility:'visible',transform:'none',translate:'none',scale:'none',rotate:'none',overflow:'visible','pointer-events':'auto','z-index':'9000','min-width':'0','min-height':'0','max-width':'none','max-height':'none','box-sizing':'border-box'};
  for(const [k,v] of Object.entries(props))host.style.setProperty(k,v,'important');
  const shadow=host.attachShadow({mode:'open'}),style=doc.createElement('style');style.textContent=css;
  const shell=doc.createElement('div');shell.className='shell';
  tab=doc.createElement('button');tab.type='button';tab.className='tab';tab.title='港島日月 · 短按展开 / 长按移动';tab.setAttribute('aria-label',tab.title);tab.setAttribute('aria-expanded','false');tab.setAttribute('aria-controls','hkd-sidebar-panel');
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d','M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);tab.append(svg);
  panel=doc.createElement('section');panel.id='hkd-sidebar-panel';panel.className='panel';panel.hidden=true;panel.setAttribute('aria-label','港島日月主题选择');
  const header=doc.createElement('div');header.className='head';const title=doc.createElement('span');title.textContent='港島日月';
  const close=doc.createElement('button');close.className='close';close.type='button';close.textContent='×';close.setAttribute('aria-label','收起主题列表');header.append(title,close);
  list=doc.createElement('div');list.className='list';panel.append(header,list);shell.append(tab,panel);shadow.append(style,shell);doc.documentElement.append(host);
  tab.addEventListener('pointerdown',e=>{
   if(gesture||e.button!==0)return;swallowClick=false;win.clearTimeout(swallowTimer);
   const r=tab.getBoundingClientRect(),g={id:e.pointerId,startX:e.clientX,startY:e.clientY,dx:e.clientX-r.left,dy:e.clientY-r.top,dragging:false,moved:false,timer:0};gesture=g;
   try{tab.setPointerCapture(e.pointerId);}catch{}
   g.timer=win.setTimeout(()=>{if(gesture!==g||g.moved)return;g.dragging=true;setOpen(false);tab.classList.add('dragging');},380);
  });
  tab.addEventListener('pointermove',e=>{
   const g=gesture;if(!g||g.id!==e.pointerId)return;
   if(!g.dragging){if(Math.hypot(e.clientX-g.startX,e.clientY-g.startY)>8){g.moved=true;win.clearTimeout(g.timer);}return;}
   e.preventDefault();position=relativePosition(viewportBox(win,doc),e.clientX-g.dx,e.clientY-g.dy);schedulePlace();
  });
  tab.addEventListener('pointerup',e=>finishGesture(e));
  tab.addEventListener('pointercancel',e=>finishGesture(e,true));
  tab.addEventListener('lostpointercapture',e=>finishGesture(e,true));
  tab.addEventListener('contextmenu',e=>e.preventDefault());
  tab.onclick=e=>{if(swallowClick){e.preventDefault();swallowClick=false;return;}setOpen(!open);};close.onclick=()=>setOpen(false,true);
  win.addEventListener('resize',schedulePlace,{passive:true});win.visualViewport?.addEventListener('resize',schedulePlace,{passive:true});win.visualViewport?.addEventListener('scroll',schedulePlace,{passive:true});
  place();
  shadow.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false,true);}});
 }
 function update(state){
  if(!state.show){if(host)remove();return;}
  if(!host?.isConnected){if(host)remove();mount();}
  if(lastAvatar!==state.avatar){finishGesture(null,true);setOpen(false);lastAvatar=state.avatar;lastKey=null;}
  const key=JSON.stringify([state.disabled,state.items]);
  if(key===lastKey){schedulePlace();return;}lastKey=key;
  list.replaceChildren();
  for(const item of state.items){
   const button=doc.createElement('button');button.type='button';button.className='item';button.disabled=state.disabled;button.title=item.theme;
   button.setAttribute('aria-current',String(item.active));button.setAttribute('aria-label',item.label+'：'+item.theme+(item.active?'（当前主题）':''));
   const label=doc.createElement('span');label.className='label';label.textContent=item.label;
   const mark=doc.createElement('span');mark.className='mark';mark.textContent=item.active?'✓':'';mark.setAttribute('aria-hidden','true');button.append(label,mark);
   button.onclick=()=>{if(button.disabled)return;setOpen(false);onChoose(item.id,state.avatar);};list.append(button);
  }
  schedulePlace();
 }
 return {update,remove,close:()=>setOpen(false)};
}

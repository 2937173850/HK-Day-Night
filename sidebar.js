import { themeSlots, slotLabel } from './slots.js';
export function sidebarState({avatar,profile,active,busy}){
 const slots=themeSlots(profile?.binding);
 return {show:!!avatar&&profile?.sidebarEnabled===true&&slots.length>1,avatar,disabled:!!busy,items:slots.map((s,i)=>({id:s.id,label:slotLabel(s,i),theme:s.theme,active:s.theme===active}))};
}
export function createSidebar(doc,onChoose){
 let host=null,tab=null,panel=null,list=null,open=false,lastAvatar=null,lastKey=null;
 const css=`
 :host{all:initial;color-scheme:light;display:block}
 *,*::before,*::after{box-sizing:border-box}
 .shell{display:flex;align-items:center;gap:5px;font:12px/1.35 system-ui,-apple-system,"Segoe UI",sans-serif;color:#26313e;direction:ltr}
 button{font:inherit;color:inherit;cursor:pointer;touch-action:manipulation;-webkit-tap-highlight-color:transparent;user-select:none}
 button:focus-visible{outline:2px solid #507498;outline-offset:-2px}
 .tab{display:grid;place-items:center;width:28px;min-width:28px;height:44px;padding:0;background:#f5f7f9;border:1px solid #8293a3;border-left:0;border-radius:0 8px 8px 0;box-shadow:1px 2px 7px #0002}
 .tab svg{width:16px;height:16px;pointer-events:none}
 .panel{width:min(190px,calc(100vw - 48px));max-height:min(52dvh,340px);overflow:auto;overscroll-behavior:contain;background:#f5f7f9;border:1px solid #8293a3;border-radius:8px;padding:7px;box-shadow:0 4px 16px #0003}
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
 function setOpen(value,focus=false){
  open=!!value;if(!panel)return;
  panel.hidden=!open;tab.setAttribute('aria-expanded',String(open));
  if(focus)(open?list.querySelector('button:not(:disabled)')??tab:tab).focus();
 }
 function remove(){host?.remove();host=tab=panel=list=null;open=false;lastKey=null;lastAvatar=null;}
 function mount(){
  for(const old of doc.querySelectorAll('hkd-theme-sidebar'))old.remove();
  host=doc.createElement('hkd-theme-sidebar');
  const props={position:'fixed',left:'0',right:'auto',top:'46%',bottom:'auto',display:'block',width:'max-content',height:'auto',margin:'0',padding:'0',border:'0',background:'transparent',opacity:'1',visibility:'visible',transform:'translateY(-50%)',overflow:'visible','pointer-events':'auto','z-index':'9000'};
  for(const [k,v] of Object.entries(props))host.style.setProperty(k,v,'important');
  const shadow=host.attachShadow({mode:'open'}),style=doc.createElement('style');style.textContent=css;
  const shell=doc.createElement('div');shell.className='shell';
  tab=doc.createElement('button');tab.type='button';tab.className='tab';tab.title='港島日月 · 主题列表';tab.setAttribute('aria-label','港島日月 · 主题列表');tab.setAttribute('aria-expanded','false');tab.setAttribute('aria-controls','hkd-sidebar-panel');
  const ns='http://www.w3.org/2000/svg',svg=doc.createElementNS(ns,'svg'),path=doc.createElementNS(ns,'path');
  svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d','M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4');path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');svg.append(path);tab.append(svg);
  panel=doc.createElement('section');panel.id='hkd-sidebar-panel';panel.className='panel';panel.hidden=true;panel.setAttribute('aria-label','港島日月主题选择');
  const header=doc.createElement('div');header.className='head';const title=doc.createElement('span');title.textContent='港島日月';
  const close=doc.createElement('button');close.className='close';close.type='button';close.textContent='×';close.setAttribute('aria-label','收起主题列表');header.append(title,close);
  list=doc.createElement('div');list.className='list';panel.append(header,list);shell.append(tab,panel);shadow.append(style,shell);doc.body.append(host);
  tab.onclick=()=>setOpen(!open);close.onclick=()=>setOpen(false,true);
  shadow.addEventListener('keydown',e=>{if(e.key==='Escape'&&open){e.preventDefault();e.stopPropagation();setOpen(false,true);}});
 }
 function update(state){
  if(!state.show){if(host)remove();return;}
  if(!host?.isConnected)mount();
  if(lastAvatar!==state.avatar){setOpen(false);lastAvatar=state.avatar;lastKey=null;}
  const key=JSON.stringify([state.disabled,state.items]);
  if(key===lastKey)return;lastKey=key;
  list.replaceChildren();
  for(const item of state.items){
   const button=doc.createElement('button');button.type='button';button.className='item';button.disabled=state.disabled;button.title=item.theme;
   button.setAttribute('aria-current',String(item.active));button.setAttribute('aria-label',item.label+'：'+item.theme+(item.active?'（当前主题）':''));
   const label=doc.createElement('span');label.className='label';label.textContent=item.label;
   const mark=doc.createElement('span');mark.className='mark';mark.textContent=item.active?'✓':'';mark.setAttribute('aria-hidden','true');button.append(label,mark);
   button.onclick=()=>{if(button.disabled)return;setOpen(false);onChoose(item.id,state.avatar);};list.append(button);
  }
 }
 return {update,remove,close:()=>setOpen(false)};
}

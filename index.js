import { isGenerating, messageFormatting, addCopyToCodeBlocks, isChatSaving, getRequestHeaders } from '../../../../script.js';
import { needsRefresh, viewportTarget } from './viewport.js';
import { ensureSettingsButton } from './mount.js';
import { controlUsable, parseRgb, luminance } from './controls.js';
import { profiles, getProfile, putProfile, nextMode } from './profiles.js';
import { mergeCache, getCache, withoutCache, referencingProfiles } from './cache.js';
import { encodeStyleTags, decodeStyleTags } from '../../../chats.js';
import { applyStylePins } from '../../../power-user.js';
import { makeSharedStyles, modeFor } from './shared-styles.js';
import { getScriptsByType, saveScriptsByType, SCRIPT_TYPES, isScopedScriptsAllowed } from '../../../extensions/regex/engine.js';
import { fits, plan, rebindPlan, tags } from './plan.js';
import { normalizeCss, colorProblem, themeProblem, resolveAppliedTheme, colorMap, cleanLocalTheme, chooseThemeSource, isHarbourTheme, canReconcileName, nativeAppearanceChanged } from './theme.js';
function bootstrap(){
 const KEY='hk_day_night';
 const ctx=()=>SillyTavern.getContext();
 const config=()=>ctx().extensionSettings[KEY]??={};
 const $el=s=>document.querySelector(s);
 const avatar=()=>{const c=ctx();return c.groupId?null:c.characters[c.characterId]?.avatar;};
 const currentProfile=()=>getProfile(config(),avatar());
 const cache=()=>getCache(config());
 function storeCache(next){
  const c=config();
  c.themeCache=next;
  // Profiles contain bindings only after migration; legacy fields cannot resurrect a deleted cache.
  c.profiles=profiles(c).map(({localThemes,...p})=>p);
  delete c.localThemes;
  ctx().saveSettingsDebounced();
 }
 const themes=()=>Array.from($el('#themes')?.options??[],o=>o.value).filter(Boolean);
 const power=()=>ctx().powerUserSettings;
 const themeNow=()=>power().theme;
 const typeOf=scope=>scope==='scoped'?SCRIPT_TYPES.SCOPED:SCRIPT_TYPES.GLOBAL;
 const scripts=scope=>getScriptsByType(typeOf(scope),{allowedOnly:false});
 const shared=makeSharedStyles({ctx,avatar,scripts,encode:encodeStyleTags,decode:decodeStyleTags});
 function syncShared(){const b=currentProfile()?.binding;if(!b||b.scope==='none'){shared.clear();return;}const m=modeFor(scripts(b.scope),b);if(m)shared.install(b,m);else shared.clear();}
 let busy=false,stamp,settingsBtn,dialog,lastSwitchToast,floatingHost,floatingButton;
 let controlFrame=0,controlTimers=[];
 function say(msg,kind='info'){if(window.toastr?.[kind])window.toastr[kind](msg,'港島日月');else console.log('[港島日月]',msg);}
 function chatBusy(){return isGenerating()||isChatSaving||$('#curEditTextarea').length>0||$('#dialogue_del_mes_ok').is(':visible');}
 function blocked(){return busy||chatBusy();}
 function validBinding(b){if(!b?.avatar||b.avatar!==avatar())throw Error('请先打开要绑定的角色私聊');if(!['none','global','scoped'].includes(b.scope))throw Error('正则范围无效');if(!themes().includes(b.dayTheme)||!themes().includes(b.nightTheme)||b.dayTheme===b.nightTheme)throw Error('主题绑定无效，请重新选择');if(b.scope==='none'){if(b.day?.length||b.night?.length)throw Error('仅主题模式不能绑定正则');return;}if(b.scope==='scoped'&&!isScopedScriptsAllowed(ctx().characters[ctx().characterId]))throw Error('请先在酒馆允许该角色的局部正则');plan(scripts(b.scope),b,'day');}
 async function readThemes(){
  // SillyTavern 1.19.0's same-origin settings endpoint. Only the themes array is used.
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{const response=await fetch('/api/settings/get',{method:'POST',headers:getRequestHeaders(),body:'{}',cache:'no-cache',signal:controller.signal});if(!response.ok)throw Error('无法读取酒馆本地主题（HTTP '+response.status+'）');const data=await response.json();if(!Array.isArray(data.themes))throw Error('酒馆未返回主题列表');return data.themes;}
  finally{clearTimeout(timer);}
 }
 function pickTheme(all,name,local){return chooseThemeSource(all,local,name);}
 function captureTheme(){const p=power(),snapshot={name:p.theme,custom_css:p.custom_css};for(const key of Object.keys(colorMap))if(typeof p[key]==='string')snapshot[key]=p[key];return snapshot;}
 function applyKnownColors(target){
  const p=power(),root=document.documentElement;
  for(const [key,[selector,variable]] of Object.entries(colorMap)){
   const value=target[key];if(typeof value!=='string')continue;
   const control=$el(selector);p[key]=value;root.style.setProperty(variable,value);
   if(control&&control.getAttribute('color')!==value)control.setAttribute('color',value);
   if(key==='main_text_color'){const parts=value.match(/rgba?\(([^)]+)\)/i)?.[1]?.split(',');if(parts?.length>=3)for(const [i,suffix] of ['R','G','B','A'].entries())root.style.setProperty('--SmartThemeCheckboxBgColor'+suffix,(parts[i]??'1').trim());}
   if(key==='blur_tint_color')$el('meta[name="theme-color"]')?.setAttribute('content',value);
  }
 }
 function problem(target){if($el('#themes')?.value!==target.name)return '主题选择器未同步';const style=$el('#custom-style');return themeProblem(target,power(),style?.textContent,!!style?.sheet&&!style.sheet.disabled,document.documentElement.style.getPropertyValue('--SmartThemeBodyColor'));}
 function dispatchTheme(name,{jquery=false}={}){
  const el=$el('#themes');if(!el||!themes().includes(name))throw Error('找不到主题：'+name);
  el.value=name;if(el.value!==name)throw Error('主题选择器拒绝目标主题');
  // Browser change reaches native listeners as well as jQuery delegated handlers.
  if(jquery&&typeof window.jQuery==='function')window.jQuery(el).val(name).trigger('change');
  else el.dispatchEvent(new Event('change',{bubbles:true}));
 }
 function dispatchCSS(css){
  const el=$el('#customCSS');if(el){el.value=css;el.dispatchEvent(new Event('input',{bubbles:true}));}
  // Use the same host style node as SillyTavern and st-mate, not a competing overlay.
  power().custom_css=css;let style=$el('#custom-style');
  if(!style){style=document.createElement('style');style.id='custom-style';document.head.append(style);}
  if(style.tagName!=='STYLE')throw Error('酒馆自定义样式节点异常');
  if(normalizeCss(style.textContent)!==normalizeCss(css))style.textContent=css;
 }
 async function setTheme(target,guard=()=>{}){
  const before={name:themeNow(),css:power().custom_css,colors:captureTheme()};
  const known=typeof target.custom_css==='string';
  const selected=()=>$el('#themes')?.value;
  const styleState=()=>{const s=$el('#custom-style');return [s?.textContent,!!s?.sheet&&!s.sheet.disabled,document.documentElement.style.getPropertyValue('--SmartThemeBodyColor')];};
  const reconcile=()=>{
   if(canReconcileName(target,power(),selected(),...styleState(),before)){power().theme=target.name;return true;}
   return false;
  };
  const nameReady=()=>themeNow()===target.name&&selected()===target.name;
  const visualReady=()=>known||before.name===target.name||nativeAppearanceChanged(before,power(),target);
  const ready=()=>{if(!nameReady())reconcile();return nameReady()&&visualReady();};
  dispatchTheme(target.name);guard();
  // Native listeners or third-party UI can finish after the dispatch returns.
  // Try the same native selector via jQuery once, then allow a bounded settle window.
  for(let attempt=0;attempt<8&&!ready();attempt++){
   await new Promise(resolve=>setTimeout(resolve,65));guard();
   if(attempt===1&&!ready())dispatchTheme(target.name,{jquery:true});
  }
  if(!ready()){
   if(!nameReady())throw Error('主题选择未同步（目标：'+target.name+'；当前：'+(themeNow()??'未知')+'）。请检查是否有固定主题绑定');
   throw Error('未能确认目标主题样式。可在共享主题缓存中导入对应 JSON 作为备用');
  }
  if(known){
   if(target.localFile||colorProblem(target,power()))applyKnownColors(target);
   if(colorProblem(target,power()))throw Error(colorProblem(target,power()));
   const style=$el('#custom-style');
   if(normalizeCss(power().custom_css)!==normalizeCss(target.custom_css)||normalizeCss(style?.textContent)!==normalizeCss(target.custom_css)||(!style?.sheet&&target.custom_css.length>0))dispatchCSS(target.custom_css);
  }
  return resolveAppliedTheme(target,before,power(),...styleState());
 }
 function wireControl(button){
  let timer,held=false;
  button.addEventListener('pointerdown',e=>{if(e.button!==0)return;held=false;clearTimeout(timer);timer=setTimeout(()=>{held=true;openSettings();},550);});
  button.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();clearTimeout(timer);held=true;openSettings();});
  for(const e of ['pointerup','pointercancel','pointerleave'])button.addEventListener(e,()=>clearTimeout(timer));
  button.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!held)switchMode();held=false;});
 }
 function drawArrow(button){
  if(button.querySelector('.hkd-adaptive-icon'))return;
  const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg'),path=document.createElementNS(ns,'path');
  svg.setAttribute('class','hkd-adaptive-icon');svg.setAttribute('viewBox','0 0 24 24');svg.setAttribute('aria-hidden','true');
  path.setAttribute('d','M4 7h15m-4-4 4 4-4 4M20 17H5m4-4-4 4 4 4');
  path.setAttribute('fill','none');path.setAttribute('stroke','currentColor');path.setAttribute('stroke-width','2.4');path.setAttribute('stroke-linecap','round');path.setAttribute('stroke-linejoin','round');
  svg.append(path);button.replaceChildren(svg);
 }
 function setFloating(show,form,label,mode,harbour){
  if(!show){if(floatingHost)floatingHost.style.setProperty('display','none','important');return;}
  if(!floatingHost?.isConnected){
   floatingHost?.remove();for(const old of document.querySelectorAll('hkd-floating-control'))old.remove();
   floatingHost=document.createElement('hkd-floating-control');
   const shadow=floatingHost.attachShadow({mode:'open'}),style=document.createElement('style');
   style.textContent=':host{all:initial}button{all:unset;box-sizing:border-box;width:34px;height:34px;display:grid;place-items:center;border-radius:9px;border:1px solid var(--hkd-edge);background:var(--hkd-bg);color:var(--hkd-fg);box-shadow:0 2px 7px #0003;font:19px/1 system-ui,sans-serif;cursor:pointer;touch-action:manipulation;user-select:none;-webkit-touch-callout:none;-webkit-user-select:none}button:focus-visible{outline:2px solid var(--hkd-fg);outline-offset:2px}button:disabled{opacity:.55;cursor:wait}svg{display:block;width:18px;height:18px;pointer-events:none}';
   floatingButton=document.createElement('button');floatingButton.type='button';wireControl(floatingButton);
   shadow.append(style,floatingButton);document.body.append(floatingHost);
  }
  const base=parseRgb(getComputedStyle(document.documentElement).getPropertyValue('--SmartThemeBlurTintColor').trim());
  const dark=base&&base[3]>.5?luminance(base)<.28:matchMedia('(prefers-color-scheme: dark)').matches;
  const values={position:'fixed',display:'block',width:'34px',height:'34px',left:'12px',right:'auto',top:'auto',margin:'0',padding:'0',border:'0',background:'transparent',opacity:'1',visibility:'visible',transform:'none','pointer-events':'auto','z-index':'10000','--hkd-bg':dark?'#242b30':'#f5f7f8','--hkd-fg':dark?'#f5f7f9':'#20262b','--hkd-edge':dark?'#a7b0b7':'#7d878e'};
  const r=form?.getBoundingClientRect(),vh=window.innerHeight;
  // Above the composer, never on the send button; keep it on-screen with the keyboard.
  values.bottom=Math.max(12,Math.min(vh-46,r&&r.top>0&&r.top<vh?vh-r.top+8:64))+'px';
  if(r&&r.width>0)values.left=Math.max(8,Math.min(window.innerWidth-42,r.left+8))+'px';
  for(const [k,v] of Object.entries(values))floatingHost.style.setProperty(k,v,'important');
  if(harbour){const glyph=mode==='night'?'☾':'☀';if(floatingButton.textContent!==glyph||floatingButton.querySelector('svg'))floatingButton.textContent=glyph;}else drawArrow(floatingButton);
  floatingButton.title=label;floatingButton.setAttribute('aria-label',label);floatingButton.disabled=busy||isGenerating();
 }
 function update(){
  if(!stamp)return;
  const profile=currentProfile(),b=profile?.binding,active=$el('#themes')?.value||themeNow();
  const harbour=isHarbourTheme(active);
  const mode=harbour?(/港島夜遊/.test(active)?'night':'day'):b&&active===b.nightTheme?'night':b&&active===b.dayTheme?'day':profile?.lastMode==='night'?'night':'day';
  stamp.dataset.mode=mode;
  const form=$el('#send_form'),left=form?.querySelector('#leftSendForm'),destination=harbour?form:(left??form);
  const design=harbour?'harbour':left?'adaptive':'adaptive-fallback';
  if(stamp.dataset.design!==design)stamp.dataset.design=design;
  if(destination&&stamp.parentElement!==destination)destination.append(stamp);
  const label=b?'切换主题 A/B（长按修改绑定）':'为当前角色绑定两套主题';
  stamp.title=label;stamp.setAttribute('aria-label',label);stamp.disabled=busy||isGenerating();
  const enabled=!!avatar()&&profile?.enabled!==false;
  stamp.hidden=!enabled;stamp.style.removeProperty('display');
  if(!enabled){setFloating(false);return;}
  if(harbour){
   const glyph=b?(mode==='night'?'☾':'☀'):'⇄';if(stamp.textContent!==glyph||stamp.querySelector('svg'))stamp.textContent=glyph;
  }else{
   drawArrow(stamp);
   const peer=left?.querySelector('#options_button');
   const iconSize=peer?parseFloat(getComputedStyle(peer,'::before').fontSize):NaN;
   const normalSize=peer?parseFloat(getComputedStyle(peer).fontSize):NaN;
   const size=Number.isFinite(iconSize)?iconSize:normalSize;
   if(Number.isFinite(size)&&size>0)stamp.style.setProperty('--hkd-peer-size',Math.min(32,Math.max(10,size))+'px');
   else stamp.style.removeProperty('--hkd-peer-size');
   if(peer)stamp.style.setProperty('--hkd-peer-color',getComputedStyle(peer).color);else stamp.style.removeProperty('--hkd-peer-color');
  }
  // A theme can hide the toolbar, SVG or whole composer, even with !important.
  // Probe the actual rendered node; only show one usable entry.
  const usable=controlUsable(stamp,harbour?stamp:stamp.querySelector('svg'));
  if(!usable){stamp.hidden=true;stamp.style.setProperty('display','none','important');}
  setFloating(!usable,form,label,mode,harbour);
 }
 function scheduleControlRefresh(){
  if(controlFrame)cancelAnimationFrame(controlFrame);
  for(const t of controlTimers)clearTimeout(t);
  controlFrame=requestAnimationFrame(()=>{controlFrame=0;update();});
  controlTimers=[100,350,800].map(ms=>setTimeout(update,ms));
 }
 function syncCheckboxes(arr){for(const s of arr){const row=document.getElementById(s.id);const input=row?.querySelector('.disable_regex');if(input)input.checked=!!s.disabled;}}
 function verifyRegex(scope,next){const current=scripts(scope);if(current.length!==next.length||next.some(s=>{const found=current.filter(x=>x.id===s.id);return found.length!==1||!!found[0].disabled!==!!s.disabled;}))throw Error('正则保存后的状态不一致');}
 async function applyBinding(b,mode,{previous=null,saveBinding=false,enabled=true,localThemes=cache()}={}){
  if(blocked())throw Error('请等生成、保存或编辑结束再操作');validBinding(b);
  const manageRegex=b.scope!=='none';
  const oldSnapshot=captureTheme(),oldTheme=oldSnapshot.name,oldCSS=oldSnapshot.custom_css,chatId=ctx().getCurrentChatId(),char=avatar();
  const chatEl=$el('#chat');
  const sameChat=()=>avatar()===char&&ctx().getCurrentChatId()===chatId;
  const guard=()=>{if(!sameChat()||chatBusy())throw Error('聊天状态已变化，请空闲时重新操作');};
  let view=null,releaseView=()=>{},restoreView=()=>{},refreshRows=[];
  function prepareView(){
   if(!chatEl)return;
   const root=chatEl.getBoundingClientRect(),oldTop=chatEl.scrollTop,oldMax=Math.max(0,chatEl.scrollHeight-chatEl.clientHeight);
   const rows=[...chatEl.querySelectorAll('.mes[mesid]')];
   const anchor=rows.find(row=>row.getBoundingClientRect().bottom>root.top&&row.getBoundingClientRect().top<root.bottom);
   // Preserve a visible text/section landmark where possible; fall back to message offset.
   const selector='p,h1,h2,h3,h4,details,blockquote,.ljth,.ljhk,.custom-ljth,.custom-ljhk';
   const landmarks=anchor?[...anchor.querySelectorAll('.mes_text :is('+selector+')')]:[];
   const mark=landmarks.find(node=>{const r=node.getBoundingClientRect();return r.top>=root.top-3&&r.top<root.bottom&&r.height>0;});
   const markText=mark?.textContent?.trim().slice(0,80),markTag=mark?.tagName;
   const savedStyle=['scroll-behavior','overflow-anchor'].map(k=>[k,chatEl.style.getPropertyValue(k),chatEl.style.getPropertyPriority(k)]);
   chatEl.style.setProperty('scroll-behavior','auto','important');chatEl.style.setProperty('overflow-anchor','none','important');
   view={oldTop,atTop:oldTop<=2,atBottom:oldMax>2&&oldMax-oldTop<=12,anchor,anchorOffset:anchor?anchor.getBoundingClientRect().top-root.top:NaN,markText,markTag,markOffset:mark?mark.getBoundingClientRect().top-root.top:NaN};
   refreshRows=manageRegex?rows.filter(row=>{const id=Number(row.getAttribute('mesid'));return Number.isInteger(id)&&id>=0&&row.querySelector('.mes_text')&&needsRefresh(ctx().chat[id],tags);}):[];
   // Cache positions once, prioritize rows visible in or near the viewport.
   const distances=new Map(refreshRows.map(row=>{const r=row.getBoundingClientRect();return [row,Math.max(root.top-r.bottom,r.top-root.bottom,0)];}));
   refreshRows.sort((a,b)=>distances.get(a)-distances.get(b));
   let userMoved=false,released=false;
   const stop=()=>{userMoved=true;releaseView();};
   const events=['touchstart','wheel','pointerdown','keydown'];
   for(const e of events)chatEl.addEventListener(e,stop,{passive:true});
   releaseView=()=>{if(released)return;released=true;for(const [k,v,priority] of savedStyle){if(v)chatEl.style.setProperty(k,v,priority);else chatEl.style.removeProperty(k);}for(const e of events)chatEl.removeEventListener(e,stop);};
   restoreView=()=>{if(userMoved||released||!sameChat()||!chatEl.isConnected)return;
    const v=view,anchor=v.anchor?.isConnected?v.anchor:null;
    const root=chatEl.getBoundingClientRect();
    const matching=anchor&&v.markText?[...anchor.querySelectorAll('.mes_text :is('+selector+')')].find(node=>node.tagName===v.markTag&&node.textContent?.trim().slice(0,80)===v.markText):null;
    const anchorNode=matching??anchor;
    const offset=matching?v.markOffset:v.anchorOffset;
    chatEl.scrollTop=viewportTarget({...v,anchorOffset:offset,newAnchorTop:anchorNode?.getBoundingClientRect().top,currentTop:chatEl.scrollTop,viewportTop:root.top,maxScroll:Math.max(0,chatEl.scrollHeight-chatEl.clientHeight)});
   };
  }
  async function redraw({rollback=false}={}){
   if(!sameChat()||isGenerating())return;
   // Use the same sanitizer options as the host's getMessageTextHTML, but retain
   // the message wrapper, st-mate toolbar, avatar, attachments and scroll geometry.
   let batchStart=performance.now(),batchCount=0;
   for(const row of refreshRows){
    if(!sameChat()||isGenerating()){if(rollback)return;throw Error('聊天已变化，停止刷新');}
    if(!row.isConnected)continue;
    const id=Number(row.getAttribute('mesid')),message=ctx().chat[id],body=row.querySelector('.mes_text');
    if(!message||!body)continue;
    const details=[...body.querySelectorAll('details')].map(x=>x.open);
    const checked=[...body.querySelectorAll('input[type="radio"]:checked')].map(x=>x.value).filter(Boolean);
    const override=message.extra?.uses_system_ui?{MESSAGE_ALLOW_SYSTEM_UI:true}:{};
    const html=messageFormatting(message.extra?.display_text||message.mes,message.name,message.is_system,message.is_user,id,override,false);
    $(body).html(html);
    [...body.querySelectorAll('details')].forEach((x,i)=>{if(i<details.length)x.open=details[i];});
    for(const radio of body.querySelectorAll('input[type="radio"]'))if(radio.value&&checked.includes(radio.value))radio.checked=true;
    addCopyToCodeBlocks(body);
    batchCount++;
    if(batchCount>=3||performance.now()-batchStart>=12){restoreView();await new Promise(resolve=>requestAnimationFrame(resolve));batchCount=0;batchStart=performance.now();}
   }
   shared.purge();restoreView();
  }
  const settleView=()=>new Promise(resolve=>requestAnimationFrame(()=>{restoreView();requestAnimationFrame(()=>{restoreView();resolve();});}));
  let old,next,oldTarget,themeTouched=false,regexTouched=false;
  busy=true;update();
  try{
   const hasBoth=[b.dayTheme,b.nightTheme].every(name=>localThemes.some(x=>x?.name===name));
   const all=hasBoth?[]:await readThemes().catch(err=>{console.warn('[港島日月] 主题列表读取失败',err);return [];});guard();validBinding(b);
   if(themeNow()!==oldTheme||power().custom_css!==oldCSS)throw Error('读取主题时设置发生变化，请重试');
   const day=pickTheme(all,b.dayTheme,localThemes),night=pickTheme(all,b.nightTheme,localThemes);
   oldTarget=oldSnapshot;
   if(!themes().includes(oldTheme))throw Error('当前主题已不在列表中，请先手动选择有效主题');
   let target=mode==='day'?day:night;
   if(manageRegex){old=scripts(b.scope).map(s=>({...s}));next=saveBinding?rebindPlan(old,b,mode,previous):plan(old,b,mode);}
   prepareView();
   // Native saveScriptsByType updates global/scoped regex memory synchronously
   // before its first await. Apply theme and redraw in the same JS turn.
   themeTouched=true;target=await setTheme(target,guard);guard();
   if(!manageRegex&&previous?.scope&&previous.scope!=='none')shared.clear();
   if(manageRegex){
   regexTouched=true;
   const persist=saveScriptsByType(next,typeOf(b.scope));
   try{
    verifyRegex(b.scope,next);syncCheckboxes(next);
    shared.install(b,mode);
    // Refresh the host's first-message style pins, including when sharing is unavailable.
    applyStylePins();shared.purge();
    await redraw();
   }finally{await persist;}
   guard();verifyRegex(b.scope,next);
   }
   await settleView();guard();
   if(problem(target)){target=await setTheme(target,guard);restoreView();}
   const err=problem(target);if(err)throw Error(err+'（聊天刷新后）');
   if(manageRegex)verifyRegex(b.scope,next);
   const previousProfile=currentProfile();
   config().profiles=putProfile(config(),{binding:b,enabled:saveBinding?enabled:previousProfile?.enabled!==false,lastMode:mode});
   if(saveBinding)storeCache(localThemes);else ctx().saveSettingsDebounced();
  }catch(e){
   console.error('[港島日月]',e);
   const failures=[];
   if(regexTouched){
    if(b.scope==='global'||avatar()===char){try{await saveScriptsByType(old,typeOf(b.scope));verifyRegex(b.scope,old);syncCheckboxes(old);}catch(err){console.error('[港島日月] regex rollback',err);failures.push('正则');}}
    else failures.push('原角色正则（角色已切换）');
   }
   if(themeTouched){try{dispatchTheme(oldTheme);if(themeNow()!==oldTheme)throw Error('原主题未恢复');applyKnownColors(oldSnapshot);if(typeof oldCSS==='string'&&(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS)))dispatchCSS(oldCSS);if(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS))throw Error('原 CSS 未恢复');if(oldTarget&&colorProblem(oldTarget,power()))throw Error('原主题颜色未恢复');}catch(err){console.error('[港島日月] theme rollback',err);failures.push('主题');}}
   if(regexTouched){try{syncShared();applyStylePins();await redraw({rollback:true});}catch(err){console.error('[港島日月] redraw rollback',err);failures.push('聊天显示');}}
   if(themeTouched||regexTouched)ctx().saveSettingsDebounced();
   if(failures.length)say('恢复未完全成功，请手动核对：'+failures.join('、'),'error');
   throw e;
  }finally{try{restoreView();}finally{releaseView();busy=false;update();scheduleControlRefresh();}}
 }
 async function switchMode(){if(blocked()){say('请等生成、保存或编辑结束再切换','warning');return;}const profile=currentProfile(),b=profile?.binding;if(!b){openSettings();return;}try{validBinding(b);}catch(e){say(e.message,'warning');openSettings();return;}const mode=nextMode(b,themeNow(),profile?.lastMode);try{await applyBinding(b,mode);if(lastSwitchToast)window.toastr?.clear?.(lastSwitchToast);lastSwitchToast=window.toastr?.success?.(mode==='night'?b.nightTheme:b.dayTheme,'港島日月',{timeOut:850,extendedTimeOut:0,showDuration:80,hideDuration:100});}catch(e){say('切换未完成：'+e.message,'error');}}
 function field(parent,label,options,value){const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.add(new Option('请选择',''));for(const [v,t] of options)select.add(new Option(t,v));select.value=value??'';wrap.append(select);parent.append(wrap);return select;}
 function openSettings(){
  if(busy)return;if(!avatar()){say('先打开任意角色的私聊','warning');return;}if(dialog?.open)return;dialog?.remove();dialog=document.createElement('dialog');dialog.id='hkd-binding-dialog';const title=document.createElement('h3');title.textContent='港島日月 / 绑定设置';dialog.append(title);const hint=document.createElement('p');hint.textContent='每张角色卡独立记住两套主题，短按切换、长按修改。仅主题模式不会改动任何正则；黎奖专用联动仍可使用。切卡不会自动换主题。';dialog.append(hint);
  const profile=currentProfile(),b=profile?.binding??{},selectedAvatar=avatar(),opts=themes().map(x=>[x,x]);
  const who=document.createElement('p');who.textContent='当前角色：'+(ctx().characters[ctx().characterId]?.name??selectedAvatar);dialog.append(who);
  const preferred=(old,fallback)=>themes().includes(old)?old:themes().includes(fallback)?fallback:undefined;
  const day=field(dialog,'主题 A（日光）',opts,preferred(b.dayTheme,themeNow()));
  const night=field(dialog,'主题 B（月色）',opts,preferred(b.nightTheme));
  const localSection=document.createElement('section');
  const localTitle=document.createElement('h4');localTitle.textContent='共享主题缓存（可选兼容）';localSection.append(localTitle);
  const localHint=document.createElement('p');localHint.textContent='默认使用酒馆已导入的主题；若原生 CSS 未切换，请选择可信的原始 JSON。已缓存的主题可供所有角色使用，同名文件会更新共享缓存。仅保存在酒馆设置，不上传 GitHub。';localSection.append(localHint);
  const localInputs={},refreshers=[];
  for(const [m,select] of [['day',day],['night',night]]){
   const label=document.createElement('label');label.textContent=m==='day'?'主题 A JSON':'主题 B JSON';
   const input=document.createElement('input');input.type='file';input.accept='.json,application/json';input.className='hkd-local-file';const status=document.createElement('small');
   const refresh=()=>{const saved=cache().some(x=>x?.name===select.value);status.textContent=input.files?.[0]?.name??(saved?' 已有共享缓存（无需再选）':' 未缓存（使用原生主题）');};
   input.addEventListener('change',refresh);select.addEventListener('change',()=>{input.value='';refresh();});refresh();refreshers.push(refresh);label.append(input,status);localSection.append(label);localInputs[m]=input;
  }
  const manager=document.createElement('details');manager.className='hkd-cache-manager';
  const summary=document.createElement('summary');manager.append(summary);
  const list=document.createElement('div');manager.append(list);localSection.append(manager);
  const importLabel=document.createElement('label');importLabel.textContent='新增／更新共享缓存（任选已导入主题 JSON）';
  const cacheInput=document.createElement('input');cacheInput.type='file';cacheInput.accept='.json,application/json';cacheInput.className='hkd-local-file';
  importLabel.append(cacheInput);manager.append(importLabel);
  const importButton=document.createElement('button');importButton.type='button';importButton.textContent='保存到共享缓存';manager.append(importButton);
  function refreshCacheUI(){
   const items=cache();summary.textContent='管理共享缓存（'+items.length+' 套）';list.replaceChildren();
   for(const item of items){
    const row=document.createElement('div');row.className='hkd-cache-row';
    const label=document.createElement('span');label.textContent=item.name+' · '+Math.ceil(item.custom_css.length/1024)+' KB';
    const remove=document.createElement('button');remove.type='button';remove.textContent='删除';
    remove.onclick=()=>{if(busy)return;const refs=referencingProfiles(profiles(config()),item.name);
     if(!window.confirm('删除共享缓存「'+item.name+'」？'+(refs?' '+refs+' 张角色卡仍绑定该主题，之后会改用酒馆原生主题。':'')+' 不删除原生美化或角色绑定。'))return;
     storeCache(withoutCache(cache(),item.name));refreshCacheUI();say('已删除缓存，原主题保留','success');};
    row.append(label,remove);list.append(row);
   }
   if(!items.length){const empty=document.createElement('small');empty.textContent='暂无缓存；可直接使用原生主题。';list.append(empty);}
   for(const refresh of refreshers)refresh();
  }
  async function parseThemeFile(file,expected){
   if(!file||file.size>4000000)throw Error('请选择不超过 4 MB 的主题 JSON');
   const parsed=JSON.parse((await file.text()).replace(/^\uFEFF/,''));
   if(!themes().includes(parsed?.name))throw Error('请先在酒馆导入对应名称的全局美化');
   return cleanLocalTheme(parsed,expected??parsed.name);
  }
  importButton.onclick=async()=>{if(busy||importButton.disabled)return;importButton.disabled=true;
   try{const item=await parseThemeFile(cacheInput.files?.[0]);if(busy)throw Error('正在切换，请稍后重试');
    if(cache().some(x=>x.name===item.name)&&!window.confirm('更新所有角色共享的「'+item.name+'」缓存？'))return;
    storeCache(mergeCache(cache(),[item]));cacheInput.value='';refreshCacheUI();say('共享缓存已保存','success');
   }catch(e){say(e.message,'error');}finally{importButton.disabled=false;}
  };
  refreshCacheUI();
  dialog.append(localSection);
  async function readSelectedLocalThemes(){
   const result=[];
   for(const [m,name] of [['day',day.value],['night',night.value]]){
    const file=localInputs[m].files?.[0];
    if(file){result.push(await parseThemeFile(file,name));}
   }
   for(const item of result)if(cache().some(x=>x.name===item.name&&x.custom_css!==item.custom_css)&&!window.confirm('更新所有角色共享的「'+item.name+'」缓存？'))throw Error('已取消更新缓存');
   return mergeCache(cache(),result);
  }
  const mode=field(dialog,'保存后使用',[['day','主题 A'],['night','主题 B']],themeNow()===b.nightTheme?'night':themeNow()===b.dayTheme?'day':profile?.lastMode==='night'?'night':'day');
  const scope=field(dialog,'正则联动（可选）',[['none','仅切换主题，不管理正则'],['global','黎奖专用：全局正则'],['scoped','黎奖专用：当前角色局部正则']],b.scope??'none');const group=document.createElement('div');dialog.append(group);let fields={};
  function populate(){group.replaceChildren();fields={day:[],night:[]};if(scope.value==='none')return;for(const m of ['day','night']){const h=document.createElement('h4');h.textContent=m==='day'?'日光':'月色';group.append(h);fields[m]=tags.map((t,i)=>{const available=scripts(scope.value).filter(s=>fits(s,i));return field(group,['顶部','卷一','卷二','小剧场'][i],available.map(s=>[s.id,s.scriptName]),b.scope===scope.value?b[m]?.[i]:undefined);});}}
  scope.addEventListener('change',populate);populate();const enabled=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=profile?.enabled!==false;enabled.append(box,' 显示切换按钮（隐藏时自动使用备用入口）');dialog.append(enabled);
  const buttons=document.createElement('div');buttons.className='hkd-buttons';const close=document.createElement('button');close.type='button';close.textContent='取消';close.onclick=()=>dialog.close();const save=document.createElement('button');save.type='button';save.textContent='保存並應用';
  save.onclick=async()=>{if(save.disabled)return;save.disabled=true;close.disabled=true;try{const newB={avatar:selectedAvatar,scope:scope.value,dayTheme:day.value,nightTheme:night.value,day:fields.day.map(s=>s.value),night:fields.night.map(s=>s.value)};validBinding(newB);const previous=currentProfile()?.binding;if(previous?.avatar===newB.avatar&&previous.scope!=='none'&&previous.scope!==newB.scope){const active=scripts(previous.scope).some(x=>[...previous.day,...previous.night].includes(x.id)&&!x.disabled);if(active)throw Error('如需停止或更换正则联动，请先关闭原绑定的启用正则（无需删除）');}const localThemes=await readSelectedLocalThemes();await applyBinding(newB,mode.value,{previous,saveBinding:true,enabled:box.checked,localThemes});dialog.close();say('绑定已保存并应用，旧文件保留','success');}catch(e){say(e.message,'error');}finally{save.disabled=false;close.disabled=false;}};
  buttons.append(close,save);dialog.append(buttons);document.body.append(dialog);dialog.showModal();
 }
 function mount(){
  const form=$el('#send_form');if(form&&(!stamp||!stamp.isConnected)){for(const old of document.querySelectorAll('[id="hkd-switch-stamp"]'))old.remove();stamp=document.createElement('button');stamp.type='button';stamp.id='hkd-switch-stamp';wireControl(stamp);form.append(stamp);}
  const parent=$el('#extensions_settings2')??$el('#extensions_settings');settingsBtn=ensureSettingsButton(document,settingsBtn,parent,openSettings);update();
 }
 $(()=>{if(!Array.isArray(config().themeCache)&&(config().binding||Array.isArray(config().profiles)||Array.isArray(config().localThemes)))storeCache(cache());mount();const formatter=ctx().messageFormatter;if(formatter?.addHook){formatter.addHook(shared.hook,{stage:formatter.stage.AFTER_REGEX,order:formatter.order.LATEST});}syncShared();let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;if(!stamp?.isConnected||!settingsBtn?.isConnected){mount();scheduleControlRefresh();}});}).observe(document.body,{childList:true,subtree:true});for(const key of ['CHAT_CHANGED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','APP_READY']){const e=ctx().eventTypes[key];if(e)ctx().eventSource.on(e,()=>{mount();if(key==='CHAT_CHANGED'||key==='APP_READY')syncShared();scheduleControlRefresh();});}
  $(document).on('change','#themes',scheduleControlRefresh);
  document.addEventListener('change',e=>{if(e.target?.id==='themes')scheduleControlRefresh();},true);
  const styleObserver=new MutationObserver(records=>{if(records.some(r=>r.target.id==='custom-style'||r.target.parentElement?.id==='custom-style'||[...r.addedNodes,...r.removedNodes].some(n=>n.id==='custom-style')))scheduleControlRefresh();});
  styleObserver.observe(document.head,{childList:true,subtree:true,characterData:true});
  window.addEventListener('resize',scheduleControlRefresh,{passive:true});window.visualViewport?.addEventListener('resize',scheduleControlRefresh,{passive:true});
  scheduleControlRefresh();});
}
bootstrap();

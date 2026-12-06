import { isGenerating, messageFormatting, addCopyToCodeBlocks, isChatSaving, getRequestHeaders } from '../../../../script.js';
import { viewportTarget } from './viewport.js';
import { ensureSettingsButton } from './mount.js';
import { ensureWandEntries, wandState } from './wand.js';
import { makeThemeReader, regexStateMatches } from './performance.js';
import { profiles, getProfile, putProfile } from './profiles.js';
import { themeSlots, validateSlots, nextMode, selectedMode, cleanAlias, slotLabel } from './slots.js';
import { createSidebar, sidebarState } from './sidebar.js';
import { mergeCache, getCache, withoutCache, referencingProfiles } from './cache.js';
import { encodeStyleTags, decodeStyleTags } from '../../../chats.js';
import { applyStylePins } from '../../../power-user.js';
import { makeSharedStyles, modeFor } from './shared-styles.js';
import { getScriptsByType, saveScriptsByType, SCRIPT_TYPES, isScopedScriptsAllowed } from '../../../extensions/regex/engine.js';
import { tags } from './plan.js';
import { regexGroups, refKey, validateGroups, planGroups, legacyAdapter, refreshSpec, bodyAffected, restoreFlags } from './regex-groups.js';
import { writeExtensionFieldBulk } from '../../../extensions.js';
import { updateReasoningUI } from '../../../reasoning.js';
import { normalizeCss, colorProblem, themeProblem, resolveAppliedTheme, colorMap, cleanLocalTheme, chooseThemeSource, canReconcileName, nativeAppearanceChanged } from './theme.js';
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
 const shared=makeSharedStyles({avatar,scripts,encode:encodeStyleTags,decode:decodeStyleTags});
 const lists=()=>({global:scripts('global'),scoped:scripts('scoped')});
 const scopedAllowed=()=>isScopedScriptsAllowed(ctx().characters[ctx().characterId]);
 function syncShared(){const b=legacyAdapter(currentProfile()?.binding,lists());if(!b||(b.scope==='scoped'&&!scopedAllowed())){shared.clear();return;}const m=modeFor(scripts(b.scope),b);if(m)shared.install(b,m);else shared.clear();}
 async function saveScope(scope,next,char){
  if(scope==='global'){await saveScriptsByType(next,typeOf(scope));return;}
  if(!char)throw Error('局部正则缺少角色标识');
  // Explicit avatar + acknowledged server result prevents a card change from
  // accidentally writing another character and detects failed persistence.
  const result=await writeExtensionFieldBulk([char],'regex_scripts',next);
  if(!result?.updated?.includes(char))throw Error('角色局部正则保存失败');
 }
 let busy=false,wand,settingsBtn,dialog,lastSwitchToast;
 let controlFrame=0;
 const sidebar=createSidebar(document,(id,char)=>{if(avatar()===char)void switchMode(id);});
 function say(msg,kind='info'){if(window.toastr?.[kind])window.toastr[kind](msg,'港島日月');else console.log('[港島日月]',msg);}
 function chatBusy(){return isGenerating()||isChatSaving||$('#curEditTextarea').length>0||$('#dialogue_del_mes_ok').is(':visible');}
 function blocked(){return busy||chatBusy();}
 function validBinding(b){
  if(!b?.avatar||b.avatar!==avatar())throw Error('请先打开要绑定的角色私聊');
  validateSlots(themeSlots(b),themes());
  const groups=regexGroups(b);validateGroups(groups,lists(),scopedAllowed());return groups;
 }
 async function readThemes(){
  // SillyTavern 1.19.0's same-origin settings endpoint. Only the themes array is used.
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{const response=await fetch('/api/settings/get',{method:'POST',headers:getRequestHeaders(),body:'{}',cache:'no-cache',signal:controller.signal});if(!response.ok)throw Error('无法读取酒馆本地主题（HTTP '+response.status+'）');const data=await response.json();if(!Array.isArray(data.themes))throw Error('酒馆未返回主题列表');return data.themes;}
  finally{clearTimeout(timer);}
 }
 const themeReader=makeThemeReader(readThemes);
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
 function update(){
  // Only suppress the night theme's obsolete decorative moon stamp, not the send button.
  const nightHarbour=/^港島夜遊(?:\s|$|\/)/.test(themeNow()??'');
  document.body.toggleAttribute('data-hkd-hide-legacy-stamp',nightHarbour);
  const profile=currentProfile(),char=avatar(),active=themeNow(),disabled=busy||isGenerating();
  sidebar.update(sidebarState({avatar:char,profile,active,busy:disabled}));
  if(!wand?.root?.isConnected)return;
  const state=wandState({avatar:char,enabled:profile?.enabled,binding:profile?.binding,active,lastMode:profile?.lastMode,busy:disabled});
  function setRow(row,label,visible,disabled){
   const text=row.querySelector('.hkd-wand-label');if(text&&text.textContent!==label)text.textContent=label;if(row.title!==label)row.title=label;
   const display=visible?'flex':'none';if(row.style.getPropertyValue('display')!==display)row.style.setProperty('display',display,'important');
   const attr=String(!!disabled);if(row.getAttribute('aria-disabled')!==attr)row.setAttribute('aria-disabled',attr);
   row.tabIndex=visible&&!disabled?0:-1;
  }
  setRow(wand.switch,state.switchLabel,state.showSwitch,state.disabled);
  setRow(wand.settings,state.settingsLabel,state.showSettings,state.disabled);
 }
 function scheduleControlRefresh(){
  if(controlFrame)return;
  controlFrame=requestAnimationFrame(()=>{controlFrame=0;const menu=$el('#extensionsMenu');if((menu&&(!wand?.root?.isConnected||wand.root.parentElement!==menu||!wand.switch?.isConnected||!wand.settings?.isConnected))||(!settingsBtn?.isConnected&&($el('#extensions_settings2')||$el('#extensions_settings'))))mount();else update();});
 }
 function syncCheckboxes(arr){for(const s of arr){const row=document.getElementById(s.id);const input=row?.querySelector('.disable_regex');if(input)input.checked=!!s.disabled;}}
 function verifyRegex(scope,next){if(!regexStateMatches(scripts(scope),next))throw Error('正则保存后的状态不一致');}
 async function applyBinding(b,mode,{previous=null,saveBinding=false,enabled=true,sidebarEnabled=false,localThemes=cache()}={}){
  if(blocked())throw Error('请等生成、保存或编辑结束再操作');validBinding(b);
  const groups=regexGroups(b);
  let spec={tags:false,placements:[],reasoning:false},legacy=null,plans=[];
  const oldSnapshot=captureTheme(),oldTheme=oldSnapshot.name,oldCSS=oldSnapshot.custom_css,chatId=ctx().getCurrentChatId(),char=avatar();
  const chatEl=$el('#chat');
  const sameChat=()=>avatar()===char&&ctx().getCurrentChatId()===chatId;
  const guard=()=>{if(!sameChat()||chatBusy())throw Error('聊天状态已变化，请空闲时重新操作');};
  let view=null,releaseView=()=>{},restoreView=()=>{},refreshRows=[];
  function prepareView(){
   if(!chatEl)return;
   const root=chatEl.getBoundingClientRect(),oldTop=chatEl.scrollTop,oldMax=Math.max(0,chatEl.scrollHeight-chatEl.clientHeight);
   const rows=[...chatEl.querySelectorAll('.mes[mesid]')];
   const positions=new Map();const rect=row=>{if(!positions.has(row))positions.set(row,row.getBoundingClientRect());return positions.get(row);};
   const anchor=rows.find(row=>{const r=rect(row);return r.bottom>root.top&&r.top<root.bottom;});
   // Preserve a visible text/section landmark where possible; fall back to message offset.
   const selector='p,h1,h2,h3,h4,details,blockquote,.ljth,.ljhk,.custom-ljth,.custom-ljhk';
   const landmarks=anchor?[...anchor.querySelectorAll('.mes_text :is('+selector+')')]:[];
   const mark=landmarks.find(node=>{const r=node.getBoundingClientRect();return r.top>=root.top-3&&r.top<root.bottom&&r.height>0;});
   const markText=mark?.textContent?.trim().slice(0,80),markTag=mark?.tagName;
   const savedStyle=['scroll-behavior','overflow-anchor'].map(k=>[k,chatEl.style.getPropertyValue(k),chatEl.style.getPropertyPriority(k)]);
   chatEl.style.setProperty('scroll-behavior','auto','important');chatEl.style.setProperty('overflow-anchor','none','important');
   view={oldTop,atTop:oldTop<=2,atBottom:oldMax>2&&oldMax-oldTop<=12,anchor,anchorOffset:anchor?rect(anchor).top-root.top:NaN,mark,markText,markTag,markOffset:mark?mark.getBoundingClientRect().top-root.top:NaN};
   refreshRows=rows.filter(row=>{const id=Number(row.getAttribute('mesid')),m=ctx().chat[id];return Number.isInteger(id)&&id>=0&&m&&(bodyAffected(m,spec,tags)||(spec.reasoning&&m.extra?.reasoning))&&row.querySelector('.mes_text');});
   // Cache positions once, prioritize rows visible in or near the viewport.
   const distances=new Map(refreshRows.map(row=>{const r=rect(row);return [row,Math.max(root.top-r.bottom,r.top-root.bottom,0)];}));
   refreshRows.sort((a,b)=>distances.get(a)-distances.get(b));
   let userMoved=false,released=false;
   const stop=()=>{userMoved=true;releaseView();};
   const events=['touchstart','wheel','pointerdown','keydown'];
   for(const e of events)chatEl.addEventListener(e,stop,{passive:true});
   releaseView=()=>{if(released)return;released=true;for(const [k,v,priority] of savedStyle){if(v)chatEl.style.setProperty(k,v,priority);else chatEl.style.removeProperty(k);}for(const e of events)chatEl.removeEventListener(e,stop);};
   restoreView=()=>{if(userMoved||released||!sameChat()||!chatEl.isConnected)return;
    const v=view,anchor=v.anchor?.isConnected?v.anchor:null;
    const root=chatEl.getBoundingClientRect();
    const matching=anchor&&v.markText?(v.mark?.isConnected&&anchor.contains(v.mark)?v.mark:[...anchor.querySelectorAll('.mes_text :is('+selector+')')].find(node=>node.tagName===v.markTag&&node.textContent?.trim().slice(0,80)===v.markText)):null;
    if(matching)v.mark=matching;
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
    if(bodyAffected(message,spec,tags)){
     const details=[...body.querySelectorAll('details')].map(x=>x.open);
     const checked=[...body.querySelectorAll('input[type="radio"]:checked')].map(x=>x.value).filter(Boolean);
     const override=message.extra?.uses_system_ui?{MESSAGE_ALLOW_SYSTEM_UI:true}:{};
     const original=message.mes;let html;
     try{html=messageFormatting(message.extra?.display_text||message.mes,message.name,message.is_system,message.is_user,id,override,false);}finally{if(message.mes!==original)message.mes=original;}
     if(body.innerHTML!==html){
      $(body).html(html);
      [...body.querySelectorAll('details')].forEach((x,i)=>{if(i<details.length)x.open=details[i];});
      for(const radio of body.querySelectorAll('input[type="radio"]'))if(radio.value&&checked.includes(radio.value))radio.checked=true;
      addCopyToCodeBlocks(body);
     }
    }
    if(spec.reasoning&&message.extra?.reasoning){const detail=row.querySelector('.mes_reasoning_details'),wasOpen=detail?.open;updateReasoningUI($(row));if(detail&&typeof wasOpen==='boolean')detail.open=wasOpen;}
    batchCount++;
    if(batchCount>=3||performance.now()-batchStart>=12){restoreView();await new Promise(resolve=>requestAnimationFrame(resolve));batchCount=0;batchStart=performance.now();}
   }
   shared.purge();restoreView();
  }
  const settleView=()=>new Promise(resolve=>requestAnimationFrame(()=>{restoreView();requestAnimationFrame(()=>{restoreView();resolve();});}));
  let oldTarget,themeTouched=false,renderTouched=false;const attempted=[];
  busy=true;update();
  try{
   const slots=themeSlots(b),selected=slots.find(s=>s.id===mode);
   if(!selected)throw Error('目标主题组不存在');const targetName=selected.theme;
   const hasTarget=localThemes.some(x=>x?.name===targetName);
   if(saveBinding)themeReader.clear();
   const all=hasTarget?[]:await themeReader.read(slots.map(s=>s.theme)).catch(err=>{console.warn('[港島日月] 主题列表读取失败',err);return [];});guard();validBinding(b);
   if(themeNow()!==oldTheme||power().custom_css!==oldCSS)throw Error('读取主题时设置发生变化，请重试');
   oldTarget=oldSnapshot;
   if(!themes().includes(oldTheme))throw Error('当前主题已不在列表中，请先手动选择有效主题');
   let target=pickTheme(all,targetName,localThemes);
   const live=lists();validateGroups(groups,live,scopedAllowed());plans=planGroups(groups,live,mode);
   legacy=legacyAdapter(b,live);const oldLegacy=legacyAdapter(previous,live);
   spec=refreshSpec(plans,legacy,oldLegacy,saveBinding);
   prepareView();
   themeTouched=true;target=await setTheme(target,guard);guard();
   // Save only scopes with actual flag changes. If a scope fails, roll back
   // each attempted scope, preserving unrelated flags and original script order.
   for(const p of plans){
    guard();verifyRegex(p.scope,p.old);
    attempted.push(p);await saveScope(p.scope,p.next,char);guard();verifyRegex(p.scope,p.next);syncCheckboxes(p.next);
   }
   if(spec.tags||spec.placements.length||spec.reasoning){
    renderTouched=true;
    if(legacy)shared.install(legacy,legacy.modeIds.day===mode?'day':'night',{purgeExisting:false});else shared.clear();
    applyStylePins();shared.purge();await redraw();
   }
   guard();
   await settleView();guard();
   if(problem(target)){target=await setTheme(target,guard);restoreView();}
   const err=problem(target);if(err)throw Error(err+'（聊天刷新后）');
   for(const p of plans)verifyRegex(p.scope,p.next);
   const previousProfile=currentProfile();
   config().profiles=putProfile(config(),{binding:b,enabled:saveBinding?enabled:previousProfile?.enabled!==false,sidebarEnabled:saveBinding?sidebarEnabled:previousProfile?.sidebarEnabled===true,lastMode:mode});
   if(saveBinding)storeCache(localThemes);else ctx().saveSettingsDebounced();
  }catch(e){
   themeReader.clear();
   console.error('[港島日月]',e);
   const failures=[];
   for(const p of attempted.reverse()){
    try{
     const current=p.scope==='global'?scripts('global'):ctx().characters.find(c=>c?.avatar===char)?.data?.extensions?.regex_scripts;
     if(!Array.isArray(current))throw Error('找不到原正则范围');
     const restored=restoreFlags(current,p.changed);await saveScope(p.scope,restored,char);
     if(p.scope==='global'||avatar()===char){verifyRegex(p.scope,restored);syncCheckboxes(restored);}
    }catch(err){console.error('[港島日月] regex rollback',err);failures.push(p.scope==='global'?'全局正则':'角色局部正则');}
   }
   if(themeTouched){try{dispatchTheme(oldTheme);if(themeNow()!==oldTheme)throw Error('原主题未恢复');applyKnownColors(oldSnapshot);if(typeof oldCSS==='string'&&(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS)))dispatchCSS(oldCSS);if(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS))throw Error('原 CSS 未恢复');if(oldTarget&&colorProblem(oldTarget,power()))throw Error('原主题颜色未恢复');}catch(err){console.error('[港島日月] theme rollback',err);failures.push('主题');}}
   if(renderTouched||attempted.length){try{syncShared();if(sameChat()){applyStylePins();await redraw({rollback:true});}}catch(err){console.error('[港島日月] redraw rollback',err);failures.push('聊天显示');}}
   if(themeTouched||attempted.length)ctx().saveSettingsDebounced();
   if(failures.length)say('恢复未完全成功，请手动核对：'+failures.join('、'),'error');
   throw e;
  }finally{try{restoreView();}finally{releaseView();busy=false;update();scheduleControlRefresh();}}
 }
 async function switchMode(requestedId){if(blocked()){say('请等生成、保存或编辑结束再切换','warning');return;}const profile=currentProfile(),b=profile?.binding;if(!b){openSettings();return;}try{validBinding(b);}catch(e){say(e.message,'warning');openSettings();return;}const mode=typeof requestedId==='string'?requestedId:nextMode(b,themeNow(),profile?.lastMode);if(!themeSlots(b).some(s=>s.id===mode)){say('目标主题已不存在，请重新打开列表','warning');return;}try{await applyBinding(b,mode);if(lastSwitchToast)window.toastr?.clear?.(lastSwitchToast);lastSwitchToast=window.toastr?.success?.(themeSlots(b).find(s=>s.id===mode)?.theme??'已切换','港島日月',{timeOut:850,extendedTimeOut:0,showDuration:80,hideDuration:100});}catch(e){say('切换未完成：'+e.message,'error');}}
 function field(parent,label,options,value){const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.add(new Option('请选择',''));for(const [v,t] of options)select.add(new Option(t,v));select.value=value??'';wrap.append(select);parent.append(wrap);return select;}
 function openSettings(){
  if(busy)return;sidebar.close();if(!avatar()){say('先打开任意角色的私聊','warning');return;}if(dialog?.open)return;themeReader.clear();dialog?.remove();dialog=document.createElement('dialog');dialog.id='hkd-binding-dialog';const title=document.createElement('h3');title.textContent='港島日月 / 绑定设置';dialog.append(title);const hint=document.createElement('p');hint.textContent='每张角色卡独立保存多套主题，每组可绑定任意全局或局部正则。魔法棒按主题组顺序循环切换；可启用迷你侧栏直接选择任意主题，长按侧栏标签可移动。切卡不会自动切换。';dialog.append(hint);
  const profile=currentProfile(),b=profile?.binding??{},selectedAvatar=avatar(),opts=themes().map(x=>[x,x]);
  const who=document.createElement('p');who.textContent='当前角色：'+(ctx().characters[ctx().characterId]?.name??selectedAvatar);dialog.append(who);
  const draft=themeSlots(b);
  if(!draft.length)draft.push({id:'day',theme:themes().includes(themeNow())?themeNow():'',regex:[]},{id:'night',theme:'',regex:[]});
  let counter=0,saving=false;
  const groupUI=new Map(),available=lists(),scopeName=s=>s==='global'?'全局':'角色局部';
  const themeSection=document.createElement('section');themeSection.className='hkd-theme-section';
  const themeHeading=document.createElement('h4');themeHeading.textContent='主题组 / 正则联动';themeSection.append(themeHeading);
  const regexHint=document.createElement('p');regexHint.textContent='切换时启用目标组正则，停用仅属于其他组的正则；同一正则可加入多组。移除组或正则保留原文件及当前状态。全局正则会影响其他角色；非纯显示正则可能改变后续输入、输出或提示词。';themeSection.append(regexHint);
  const cards=document.createElement('div');themeSection.append(cards);
  const addGroup=document.createElement('button');addGroup.type='button';addGroup.textContent='+ 添加主题';addGroup.className='hkd-add-theme';themeSection.append(addGroup);
  dialog.append(themeSection);
  const localSection=document.createElement('section');
  const localTitle=document.createElement('h4');localTitle.textContent='共享主题缓存（可选兼容）';localSection.append(localTitle);
  const localHint=document.createElement('p');localHint.textContent='仅用于已导入酒馆的主题：若原生切换未应用 CSS，可选择对应原始 JSON 作为兼容备份。不支持直接使用未导入的主题。已有缓存无需重复选择；同名文件更新后供所有角色使用，仅保存在酒馆设置，不上传 GitHub。';localSection.append(localHint);
  function refreshGroupCache(slot){
   const ui=groupUI.get(slot.id);if(!ui)return;
   const saved=cache().some(t=>t.name===slot.theme);
   ui.status.textContent=ui.file.files?.[0]?.name??(saved?'已有共享缓存（无需再选）':'未缓存（使用原生主题）');
  }
  function renderRegex(slot){
   const ui=groupUI.get(slot.id);ui.rows.replaceChildren();
   ui.regexSummary.textContent='绑定正则（'+slot.regex.length+' 条）';
   for(const ref of slot.regex){
    const script=available[ref.scope]?.find(s=>s.id===ref.id);
    const row=document.createElement('div');row.className='hkd-regex-row';
    const name=document.createElement('span');name.textContent='['+scopeName(ref.scope)+'] '+(script?.scriptName??'已缺失，请移除');
    if(!script)name.classList.add('hkd-missing');
    const remove=document.createElement('button');remove.type='button';remove.textContent='移除';
    remove.onclick=()=>{if(busy||saving)return;slot.regex=slot.regex.filter(r=>refKey(r)!==refKey(ref));renderRegex(slot);};
    row.append(name,remove);ui.rows.append(row);
   }
   ui.picker.replaceChildren(new Option('选择要添加的正则',''));
   const used=new Set(slot.regex.map(refKey));
   for(const scope of ['global','scoped']){
    const optgroup=document.createElement('optgroup');optgroup.label=scopeName(scope);
    for(const script of available[scope]??[]){
     if(!script.id||used.has(refKey({scope,id:script.id})))continue;
     optgroup.append(new Option((script.scriptName??script.id)+(script.markdownOnly&&!script.promptOnly?'':'（非纯显示）'),refKey({scope,id:script.id})));
    }
    if(optgroup.children.length)ui.picker.append(optgroup);
   }
   ui.add.disabled=true;
  }
  let mode;
  function refreshNumbers(){
   for(const [i,slot] of draft.entries()){
    const ui=groupUI.get(slot.id);ui.heading.textContent=slotLabel(slot,i);ui.remove.disabled=draft.length<=1;
   }
   if(mode){
    const chosen=mode.value;mode.replaceChildren(...draft.map((s,i)=>new Option(slotLabel(s,i)+(s.theme?' — '+s.theme:''),s.id)));
    mode.value=draft.some(s=>s.id===chosen)?chosen:selectedMode(draft,themeNow(),profile?.lastMode);
   }
  }
  function mountGroup(slot){
   const card=document.createElement('div');card.className='hkd-regex-group hkd-theme-group';
   const header=document.createElement('div');header.className='hkd-theme-heading';
   const heading=document.createElement('h4'),remove=document.createElement('button');remove.type='button';remove.textContent='删除主题组';header.append(heading,remove);card.append(header);
   const aliasWrap=document.createElement('label');aliasWrap.textContent='自定义名称（可选，留空使用默认编号）';
   const alias=document.createElement('input');alias.type='text';alias.maxLength=48;alias.placeholder='例如：日常、夜读、跑剧情';alias.className='hkd-slot-alias';alias.value=slot.alias??'';aliasWrap.append(alias);card.append(aliasWrap);
   alias.oninput=()=>{slot.alias=cleanAlias(alias.value);refreshNumbers();};alias.onblur=()=>{alias.value=slot.alias??'';};
   const select=field(card,'全局美化',opts,slot.theme);
   if(slot.theme&&!themes().includes(slot.theme)){select.add(new Option('已缺失：'+slot.theme,slot.theme));select.value=slot.theme;}
   const regex=document.createElement('details'),regexSummary=document.createElement('summary');regex.append(regexSummary);
   const rows=document.createElement('div'),pickerRow=document.createElement('div');pickerRow.className='hkd-regex-picker';
   const picker=document.createElement('select'),add=document.createElement('button');add.type='button';add.textContent='+ 添加';
   picker.onchange=()=>{add.disabled=!picker.value;};
   add.onclick=()=>{if(busy||saving||!picker.value)return;const [scope,id]=JSON.parse(picker.value);if(scope==='scoped'&&!scopedAllowed()){say('请先在酒馆允许该角色的局部正则','warning');return;}slot.regex.push({scope,id});renderRegex(slot);};
   pickerRow.append(picker,add);regex.append(rows,pickerRow);card.append(regex);
   const local=document.createElement('details'),localSummary=document.createElement('summary');localSummary.textContent='兼容备份 JSON（可选）';local.append(localSummary);
   const file=document.createElement('input');file.type='file';file.accept='.json,application/json';file.className='hkd-local-file';const status=document.createElement('small');local.append(file,status);card.append(local);
   groupUI.set(slot.id,{card,heading,remove,select,rows,picker,add,regexSummary,file,status});
   select.onchange=()=>{slot.theme=select.value;file.value='';refreshGroupCache(slot);refreshNumbers();};
   file.onchange=()=>refreshGroupCache(slot);
   remove.onclick=()=>{if(busy||saving||draft.length<=1)return;const i=draft.indexOf(slot);if(i<0)return;draft.splice(i,1);groupUI.delete(slot.id);card.remove();refreshNumbers();};
   cards.append(card);renderRegex(slot);refreshGroupCache(slot);
  }
  for(const slot of draft)mountGroup(slot);
  addGroup.onclick=()=>{if(busy||saving)return;let id;do{id='slot-'+(++counter);}while(draft.some(s=>s.id===id));const slot={id,theme:'',regex:[]};draft.push(slot);mountGroup(slot);refreshNumbers();};
  refreshNumbers();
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
   for(const slot of draft)refreshGroupCache(slot);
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
  async function readSelectedLocalThemes(selections){
   const result=[];
   for(const {file,name} of selections)if(file)result.push(await parseThemeFile(file,name));
   for(const item of result)if(cache().some(x=>x.name===item.name&&x.custom_css!==item.custom_css)&&!window.confirm('更新所有角色共享的「'+item.name+'」缓存？'))throw Error('已取消更新缓存');
   return mergeCache(cache(),result);
  }
  mode=field(dialog,'保存后使用',draft.map((s,i)=>[s.id,slotLabel(s,i)+(s.theme?' — '+s.theme:'')]),selectedMode(draft,themeNow(),profile?.lastMode));
  refreshNumbers();
  const enabled=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=profile?.enabled!==false;enabled.append(box,' 在魔法棒中显示快捷切换入口');dialog.append(enabled);
  const sidebarLabel=document.createElement('label'),sidebarBox=document.createElement('input');sidebarBox.type='checkbox';sidebarBox.checked=profile?.sidebarEnabled===true;sidebarLabel.append(sidebarBox,' 显示迷你主题侧栏（短按展开，长按移动）');dialog.append(sidebarLabel);
  const buttons=document.createElement('div');buttons.className='hkd-buttons';const close=document.createElement('button');close.type='button';close.textContent='取消';close.onclick=()=>dialog.close();const save=document.createElement('button');save.type='button';save.textContent='保存並應用';
  dialog.addEventListener('cancel',e=>{if(saving||busy)e.preventDefault();});
  save.onclick=async()=>{
   if(saving||busy)return;
   saving=true;const controls=[...dialog.querySelectorAll('button,input,select')].map(el=>[el,el.disabled]);
   for(const [el] of controls)el.disabled=true;
   try{
    const newB={avatar:selectedAvatar,slots:themeSlots({slots:draft})},chosen=mode.value,show=box.checked,showSidebar=sidebarBox.checked;
    validBinding(newB);
    const previous=currentProfile()?.binding,selections=draft.map(s=>({name:s.theme,file:groupUI.get(s.id).file.files?.[0]}));
    const localThemes=await readSelectedLocalThemes(selections);
    await applyBinding(newB,chosen,{previous,saveBinding:true,enabled:show,sidebarEnabled:showSidebar,localThemes});
    dialog.close();say('绑定已保存并应用，旧文件保留','success');
   }catch(e){say(e.message,'error');}
   finally{saving=false;for(const [el,disabled] of controls)el.disabled=disabled;}
  };
  buttons.append(close,save);dialog.append(buttons);document.body.append(dialog);dialog.showModal();
 }
 function mount(){
  const menu=$el('#extensionsMenu');
  if(menu)wand=ensureWandEntries(document,menu,{switch:switchMode,settings:openSettings});
  const parent=$el('#extensions_settings2')??$el('#extensions_settings');
  settingsBtn=ensureSettingsButton(document,settingsBtn,parent,openSettings);update();
 }
 $(()=>{
  if(!Array.isArray(config().themeCache)&&(config().binding||Array.isArray(config().profiles)||Array.isArray(config().localThemes)))storeCache(cache());
  // Clean up orphan UI from older releases if the host retained it.
  for(const old of document.querySelectorAll('[id="hkd-switch-stamp"],hkd-floating-control'))old.remove();
  mount();
  const formatter=ctx().messageFormatter;
  if(formatter?.addHook)formatter.addHook(shared.hook,{stage:formatter.stage.AFTER_REGEX,order:formatter.order.LATEST});
  syncShared();
  const observer=new MutationObserver(()=>{
   const menu=$el('#extensionsMenu');
   if((menu&&(!wand?.root?.isConnected||wand.root.parentElement!==menu||!wand.switch?.isConnected||!wand.settings?.isConnected))||(!settingsBtn?.isConnected&&($el('#extensions_settings2')||$el('#extensions_settings'))))scheduleControlRefresh();
  });
  observer.observe(document.body,{childList:true,subtree:true});
  for(const key of ['CHAT_CHANGED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','APP_READY']){
   const e=ctx().eventTypes[key];if(e)ctx().eventSource.on(e,()=>{if(key==='CHAT_CHANGED'||key==='APP_READY'){sidebar.close();syncShared();}scheduleControlRefresh();});
  }
  $(document).on('change','#themes',scheduleControlRefresh);
  document.addEventListener('change',e=>{if(e.target?.id==='themes')scheduleControlRefresh();},true);
  // Refresh the current target label when opening the original wand.
  $(document).on('click','#extensionsMenuButton',()=>{update();scheduleControlRefresh();});
  scheduleControlRefresh();
 });
}
bootstrap();

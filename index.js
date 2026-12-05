import { isGenerating, redisplayChat, isChatSaving, getRequestHeaders } from '../../../../script.js';
import { getScriptsByType, saveScriptsByType, SCRIPT_TYPES, isScopedScriptsAllowed } from '../../../extensions/regex/engine.js';
import { fits, plan, rebindPlan, tags } from './plan.js';
import { normalizeCss, colorProblem, themeProblem, resolveAppliedTheme } from './theme.js';
function bootstrap(){
 const KEY='hk_day_night';
 const ctx=()=>SillyTavern.getContext();
 const config=()=>ctx().extensionSettings[KEY]??={};
 const $el=s=>document.querySelector(s);
 const avatar=()=>{const c=ctx();return c.groupId?null:c.characters[c.characterId]?.avatar;};
 const themes=()=>Array.from($el('#themes')?.options??[],o=>o.value).filter(Boolean);
 const power=()=>ctx().powerUserSettings;
 const themeNow=()=>power().theme;
 const typeOf=scope=>scope==='scoped'?SCRIPT_TYPES.SCOPED:SCRIPT_TYPES.GLOBAL;
 const scripts=scope=>getScriptsByType(typeOf(scope),{allowedOnly:false});
 let busy=false,stamp,settingsBtn,dialog;
 function say(msg,kind='info'){if(window.toastr?.[kind])window.toastr[kind](msg,'港島日月');else console.log('[港島日月]',msg);}
 function chatBusy(){return isGenerating()||isChatSaving||$('#curEditTextarea').length>0||$('#dialogue_del_mes_ok').is(':visible');}
 function blocked(){return busy||chatBusy();}
 function validBinding(b){if(!b?.avatar||b.avatar!==avatar())throw Error('请先打开已绑定的黎奖私聊');if(!['global','scoped'].includes(b.scope))throw Error('正则范围无效');if(!themes().includes(b.dayTheme)||!themes().includes(b.nightTheme)||b.dayTheme===b.nightTheme)throw Error('主题绑定无效，请重新选择');if(b.scope==='scoped'&&!isScopedScriptsAllowed(ctx().characters[ctx().characterId]))throw Error('请先在酒馆允许该角色的局部正则');plan(scripts(b.scope),b,'day');}
 async function readThemes(){
  // SillyTavern 1.19.0's same-origin settings endpoint. Only the themes array is used.
  const controller=new AbortController(),timer=setTimeout(()=>controller.abort(),8000);
  try{const response=await fetch('/api/settings/get',{method:'POST',headers:getRequestHeaders(),body:'{}',cache:'no-cache',signal:controller.signal});if(!response.ok)throw Error('无法读取酒馆本地主题（HTTP '+response.status+'）');const data=await response.json();if(!Array.isArray(data.themes))throw Error('酒馆未返回主题列表');return data.themes;}
  finally{clearTimeout(timer);}
 }
 function pickTheme(all,name){const matches=all.filter(x=>x?.name===name);if(matches.length!==1)throw Error(matches.length?'有同名主题，请更换不同名称：'+name:'本地主题不存在，请确认已导入：'+name);return matches[0];}
 function problem(target){const style=$el('#custom-style');return themeProblem(target,power(),style?.textContent,!!style?.sheet&&!style.sheet.disabled,document.documentElement.style.getPropertyValue('--SmartThemeBodyColor'));}
 function dispatchTheme(name){const el=$el('#themes');if(!el||!themes().includes(name))throw Error('找不到主题：'+name);el.value=name;if(el.value!==name)throw Error('主题选择器拒绝目标主题');if(typeof window.jQuery==='function')window.jQuery(el).val(name).trigger('change');else el.dispatchEvent(new Event('change',{bubbles:true}));}
 function dispatchCSS(css){const el=$el('#customCSS');if(!el)throw Error('找不到酒馆自定义 CSS 编辑器');el.value=css;el.dispatchEvent(new Event('input',{bubbles:true}));}
 async function setTheme(target){
  const before={name:themeNow(),css:power().custom_css};
  dispatchTheme(target.name);
  // Other UI extensions may complete their native theme handler asynchronously.
  await new Promise(resolve=>setTimeout(resolve,160));
  const known=typeof target.custom_css==='string';
  const css=known?target.custom_css:power().custom_css;
  const changed=before.name===target.name||normalizeCss(css)!==normalizeCss(before.css);
  if(themeNow()===target.name&&!colorProblem(target,power())&&typeof css==='string'&&(known||changed)){
   const style=$el('#custom-style');
   if(normalizeCss(style?.textContent)!==normalizeCss(css)||normalizeCss(power().custom_css)!==normalizeCss(css)||(!style?.sheet&&css.length>0))dispatchCSS(css);
  }
  const style=$el('#custom-style');
  return resolveAppliedTheme(target,before,power(),style?.textContent,!!style?.sheet&&!style.sheet.disabled,document.documentElement.style.getPropertyValue('--SmartThemeBodyColor'));
 }
 function update(){if(!stamp)return;const b=config().binding;const mode=b&&themeNow()===b.nightTheme?'night':b&&themeNow()===b.dayTheme?'day':/AFTER DARK|港島夜遊/.test(themeNow())?'night':'day';stamp.dataset.mode=mode;stamp.textContent=mode==='night'?'☾':'☀';stamp.title=stamp.ariaLabel=b?'切换日月（长按修改绑定）':'绑定港島日月';stamp.disabled=busy||isGenerating();stamp.hidden=config().enabled===false||!!b&&avatar()!==b.avatar;}
 function syncCheckboxes(arr){for(const s of arr){const row=document.getElementById(s.id);const input=row?.querySelector('.disable_regex');if(input)input.checked=!!s.disabled;}}
 function verifyRegex(scope,next){const current=scripts(scope);if(current.length!==next.length||next.some(s=>{const found=current.filter(x=>x.id===s.id);return found.length!==1||!!found[0].disabled!==!!s.disabled;}))throw Error('正则保存后的状态不一致');}
 async function applyBinding(b,mode,{previous=null,saveBinding=false,enabled=true}={}){
  if(blocked())throw Error('请等生成、保存或编辑结束再操作');validBinding(b);
  const oldTheme=themeNow(),oldCSS=power().custom_css,chatId=ctx().getCurrentChatId(),char=avatar();
  const chatEl=$el('#chat'),first=chatEl?.querySelector('.mes[mesid]'),start=Number(first?.getAttribute('mesid'));
  const bottom=chatEl?chatEl.scrollHeight-chatEl.scrollTop-chatEl.clientHeight<80:false,top=chatEl?.scrollTop??0;
  const sameChat=()=>avatar()===char&&ctx().getCurrentChatId()===chatId;
  const guard=()=>{if(!sameChat()||chatBusy())throw Error('聊天状态已变化，请空闲时重新操作');};
  const redraw=async()=>{if(first&&Number.isInteger(start)&&start>=0&&sameChat()&&!isGenerating()){await redisplayChat({startIndex:start,fade:false});if(chatEl)chatEl.scrollTop=bottom?chatEl.scrollHeight:top;}};
  let old,next,oldTarget,themeTouched=false,regexTouched=false;
  busy=true;update();
  try{
   const all=await readThemes();guard();validBinding(b);
   if(themeNow()!==oldTheme||power().custom_css!==oldCSS)throw Error('读取主题时设置发生变化，请重试');
   const day=pickTheme(all,b.dayTheme),night=pickTheme(all,b.nightTheme);
   oldTarget=pickTheme(all,oldTheme);
   if(!themes().includes(oldTheme))throw Error('当前主题已不在列表中，请先手动选择有效主题');
   let target=mode==='day'?day:night;
   old=scripts(b.scope).map(s=>({...s}));next=saveBinding?rebindPlan(old,b,mode,previous):plan(old,b,mode);
   // Theme is checked before a single regex is changed.
   themeTouched=true;target=await setTheme(target);guard();
   regexTouched=true;await saveScriptsByType(next,typeOf(b.scope));guard();verifyRegex(b.scope,next);syncCheckboxes(next);
   await redraw();guard();
   // Allow synchronous and next-frame UI changes; verify again after chat re-render.
   await new Promise(resolve=>setTimeout(resolve,120));guard();
   if(problem(target)){target=await setTheme(target);guard();}
   const err=problem(target);if(err)throw Error(err+'（聊天刷新后）');
   verifyRegex(b.scope,next);
   if(saveBinding){config().binding=b;config().enabled=enabled;}
   ctx().saveSettingsDebounced();
  }catch(e){
   console.error('[港島日月]',e);
   const failures=[];
   if(regexTouched){
    if(b.scope==='global'||avatar()===char){try{await saveScriptsByType(old,typeOf(b.scope));verifyRegex(b.scope,old);syncCheckboxes(old);}catch(err){console.error('[港島日月] regex rollback',err);failures.push('正则');}}
    else failures.push('原角色正则（角色已切换）');
   }
   if(themeTouched){try{dispatchTheme(oldTheme);if(themeNow()!==oldTheme)throw Error('原主题未恢复');if(typeof oldCSS==='string'&&(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS)))dispatchCSS(oldCSS);if(normalizeCss(power().custom_css)!==normalizeCss(oldCSS)||normalizeCss($el('#custom-style')?.textContent)!==normalizeCss(oldCSS))throw Error('原 CSS 未恢复');if(oldTarget&&colorProblem(oldTarget,power()))throw Error('原主题颜色未恢复');}catch(err){console.error('[港島日月] theme rollback',err);failures.push('主题');}}
   if(regexTouched){try{await redraw();}catch(err){console.error('[港島日月] redraw rollback',err);failures.push('聊天显示');}}
   if(themeTouched||regexTouched)ctx().saveSettingsDebounced();
   if(failures.length)say('恢复未完全成功，请手动核对：'+failures.join('、'),'error');
   throw e;
  }finally{busy=false;update();}
 }
 async function switchMode(){if(blocked()){say('请等生成、保存或编辑结束再切换','warning');return;}const b=config().binding;if(!b){openSettings();return;}try{validBinding(b);}catch(e){say(e.message,'warning');openSettings();return;}const mode=themeNow()===b.nightTheme?'day':'night';try{await applyBinding(b,mode);say(mode==='night'?'月色未寄。':'日光未寄。','success');}catch(e){say('切换未完成：'+e.message,'error');}}
 function field(parent,label,options,value){const wrap=document.createElement('label');wrap.textContent=label;const select=document.createElement('select');select.add(new Option('请选择',''));for(const [v,t] of options)select.add(new Option(t,v));select.value=value??'';wrap.append(select);parent.append(wrap);return select;}
 function openSettings(){
  if(busy)return;if(!avatar()){say('先打开现代黎奖的私聊','warning');return;}if(dialog?.open)return;dialog?.remove();dialog=document.createElement('dialog');dialog.id='hkd-binding-dialog';const title=document.createElement('h3');title.textContent='港島日月 / 绑定设置';dialog.append(title);const hint=document.createElement('p');hint.textContent='随时修改绑定，无需删除旧主题或正则。保存后立即应用所选模式。仅支持同一范围内的八份显示正则；不自动启用角色权限。';dialog.append(hint);
  const b=config().binding??{},selectedAvatar=avatar(),opts=themes().map(x=>[x,x]),preferred=(old,names)=>themes().includes(old)?old:names.find(x=>themes().includes(x));
  const day=field(dialog,'白天主题',opts,preferred(b.dayTheme,['港島生活誌 / DAILY EDITION','港島生活誌 DAILY EDITION · Tram Fix','港島生活誌 DAILY EDITION']));
  const night=field(dialog,'夜间主题',opts,preferred(b.nightTheme,['港島夜遊 / AFTER DARK','港島夜遊 / AFTER DARK V3']));
  const mode=field(dialog,'保存后使用',[['day','日光'],['night','月色']],themeNow()===b.nightTheme||/AFTER DARK|港島夜遊/.test(themeNow())?'night':'day');
  const scope=field(dialog,'正则范围',[['global','全局正则'],['scoped','当前角色局部正则']],b.scope??(['global','scoped'].find(x=>scripts(x).some(s=>fits(s,0)))??'global'));const group=document.createElement('div');dialog.append(group);let fields={};
  function populate(){group.replaceChildren();for(const m of ['day','night']){const h=document.createElement('h4');h.textContent=m==='day'?'日光':'月色';group.append(h);fields[m]=tags.map((t,i)=>{const available=scripts(scope.value).filter(s=>fits(s,i));return field(group,['顶部','卷一','卷二','小剧场'][i],available.map(s=>[s.id,s.scriptName]),b.scope===scope.value?b[m]?.[i]:undefined);});}}
  scope.addEventListener('change',populate);populate();const enabled=document.createElement('label'),box=document.createElement('input');box.type='checkbox';box.checked=config().enabled!==false;enabled.append(box,' 显示邮票切换按钮');dialog.append(enabled);
  const buttons=document.createElement('div');buttons.className='hkd-buttons';const close=document.createElement('button');close.type='button';close.textContent='取消';close.onclick=()=>dialog.close();const save=document.createElement('button');save.type='button';save.textContent='保存並應用';
  save.onclick=async()=>{if(save.disabled)return;save.disabled=true;close.disabled=true;try{const newB={avatar:selectedAvatar,scope:scope.value,dayTheme:day.value,nightTheme:night.value,day:fields.day.map(s=>s.value),night:fields.night.map(s=>s.value)};validBinding(newB);const previous=config().binding;if(previous?.avatar===newB.avatar&&previous.scope!==newB.scope){const active=scripts(previous.scope).some(x=>[...previous.day,...previous.night].includes(x.id)&&!x.disabled);if(active)throw Error('如需更换正则范围，请先关闭原绑定的启用正则（无需删除）');}await applyBinding(newB,mode.value,{previous,saveBinding:true,enabled:box.checked});dialog.close();say('绑定已保存并应用，旧文件保留','success');}catch(e){say(e.message,'error');}finally{save.disabled=false;close.disabled=false;}};
  buttons.append(close,save);dialog.append(buttons);document.body.append(dialog);dialog.showModal();
 }
 function mount(){
  const form=$el('#send_form');if(form&&!form.contains(stamp)){stamp=document.createElement('button');stamp.type='button';stamp.id='hkd-switch-stamp';let timer,held=false;stamp.addEventListener('pointerdown',e=>{if(e.button!==0)return;held=false;clearTimeout(timer);timer=setTimeout(()=>{held=true;openSettings();},550);});stamp.addEventListener('contextmenu',e=>{e.preventDefault();e.stopPropagation();clearTimeout(timer);held=true;openSettings();});for(const e of ['pointerup','pointercancel','pointerleave'])stamp.addEventListener(e,()=>clearTimeout(timer));stamp.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(!held)switchMode();held=false;});form.append(stamp);}
  const parent=$el('#extensions_settings2')??$el('#extensions_settings');if(parent&&!parent.contains(settingsBtn)){settingsBtn=document.createElement('button');settingsBtn.type='button';settingsBtn.id='hkd-settings-button';settingsBtn.className='menu_button';settingsBtn.textContent='港島日月 · 修改／重新绑定';settingsBtn.onclick=openSettings;parent.append(settingsBtn);}update();
 }
 $(()=>{mount();let pending=false;new MutationObserver(()=>{if(pending)return;pending=true;requestAnimationFrame(()=>{pending=false;if(!$el('#hkd-switch-stamp')||!$el('#hkd-settings-button'))mount();});}).observe(document.body,{childList:true,subtree:true});for(const key of ['CHAT_CHANGED','GENERATION_STARTED','GENERATION_ENDED','GENERATION_STOPPED','APP_READY']){const e=ctx().eventTypes[key];if(e)ctx().eventSource.on(e,()=>{mount();setTimeout(update,100);});}$(document).on('change','#themes',update);});
}
bootstrap();

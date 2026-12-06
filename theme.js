const colorKeys=["main_text_color","italics_text_color","underline_text_color","quote_text_color","blur_tint_color","chat_tint_color","user_mes_blur_tint_color","bot_mes_blur_tint_color","shadow_color","border_color"];
export function normalizeCss(v){return typeof v==='string'?v.replace(/\r\n?/g,'\n'):null;}
export function normalizeColor(v){return typeof v==='string'?v.replace(/\s+/g,'').toLowerCase():null;}
export function colorProblem(target,p){for(const k of colorKeys)if(typeof target[k]==='string'&&normalizeColor(target[k])!==normalizeColor(p[k]))return '主题颜色未应用：'+k;return '';}
export function themeProblem(target,p,styleText,styleActive,bodyColor){
 if(p.theme!==target.name)return '主题名称未切换';
 const color=colorProblem(target,p);if(color)return color;
 if(typeof target.custom_css!=='string')return '目标主题没有自定义 CSS';
 if(normalizeCss(p.custom_css)!==normalizeCss(target.custom_css))return '设置中的 CSS 未切换';
 if(normalizeCss(styleText??(target.custom_css===''?'':null))!==normalizeCss(target.custom_css)||(!styleActive&&target.custom_css.length>0))return '页面中的 CSS 未切换';
 if(typeof target.main_text_color==='string'&&normalizeColor(bodyColor)!==normalizeColor(target.main_text_color))return '页面中的主题颜色未切换';
 return '';
}

export function resolveAppliedTheme(target,before,p,styleText,styleActive,bodyColor){
 const known=typeof target.custom_css==='string';
 if(p.theme!==target.name)throw Error('原生主题名称未切换');
 const colors=colorProblem(target,p);if(colors)throw Error(colors);
 const css=known?target.custom_css:p.custom_css;
 if(typeof css!=='string')throw Error('原生切换后仍无法读取 CSS，请先在酒馆主题列表手动切换');
 if(!known&&before.name!==target.name&&!nativeAppearanceChanged(before,p,target))throw Error('原生主题名称已切换，但未能确认目标样式；可使用共享主题缓存作为备用');
 // Reapplying an already active theme may legitimately leave an empty CSS string.
 const resolved={...target,custom_css:css};
 const err=themeProblem(resolved,p,styleText,styleActive,bodyColor);if(err)throw Error(err);
 return resolved;
}

export const colorMap={"main_text_color":["#main-text-color-picker","--SmartThemeBodyColor"],"italics_text_color":["#italics-color-picker","--SmartThemeEmColor"],"underline_text_color":["#underline-color-picker","--SmartThemeUnderlineColor"],"quote_text_color":["#quote-color-picker","--SmartThemeQuoteColor"],"blur_tint_color":["#blur-tint-color-picker","--SmartThemeBlurTintColor"],"chat_tint_color":["#chat-tint-color-picker","--SmartThemeChatTintColor"],"user_mes_blur_tint_color":["#user-mes-blur-tint-color-picker","--SmartThemeUserMesBlurTintColor"],"bot_mes_blur_tint_color":["#bot-mes-blur-tint-color-picker","--SmartThemeBotMesBlurTintColor"],"shadow_color":["#shadow-color-picker","--SmartThemeShadowColor"],"border_color":["#border-color-picker","--SmartThemeBorderColor"]};
export function cleanLocalTheme(raw,expectedName){
 if(!raw||typeof raw!=='object'||raw.name!==expectedName)throw Error('文件内的主题名称与所选主题不一致');
 if(typeof raw.custom_css!=='string'||raw.custom_css.length>2000000)throw Error('请选择含 custom_css 字段的主题 JSON（允许空 CSS，上限 2 MB）');
 const out={name:raw.name,custom_css:raw.custom_css};
 for(const key of Object.keys(colorMap)){
  if(raw[key]===undefined)continue;
  if(typeof raw[key]!=='string'||!/^rgba?\(\s*[\d.]+%?\s*,\s*[\d.]+%?\s*,\s*[\d.]+%?(?:\s*,\s*[\d.]+%?)?\s*\)$/i.test(raw[key]))throw Error('主题颜色格式不支持：'+key);
  out[key]=raw[key];
 }
 if(!out.main_text_color)throw Error('主题文件缺少正文颜色');
 return out;
}
export function chooseThemeSource(server,local,name){
 const found=Array.isArray(local)?local.find(x=>x?.name===name):null;
 if(found)return {...cleanLocalTheme(found,name),localFile:true};
 const matches=Array.isArray(server)?server.filter(x=>x?.name===name):[];
 if(matches.length>1)throw Error('有同名主题，请更换不同名称：'+name);
 return matches[0]??{name};
}

export function isHarbourTheme(name){return /^(?:港島生活誌|港島夜遊)(?:\s|$|\/)/.test(String(name??''));}
export function nativeCssChanged(before,after){return typeof after==='string'&&after.replace(/\r\n?/g,'\n')!==String(before??'').replace(/\r\n?/g,'\n');}

export function canReconcileName(target,p,selected,styleText,styleActive,bodyColor,before){
 if(selected!==target.name||p.theme===target.name||typeof target.custom_css!=='string')return false;
 const changed=normalizeCss(target.custom_css)!==normalizeCss(before.css)||Object.keys(colorMap).some(k=>typeof target[k]==='string'&&normalizeColor(target[k])!==normalizeColor(before.colors?.[k]));
 if(!changed)return false;
 return !themeProblem(target,{...p,theme:target.name},styleText,styleActive,bodyColor);
}
export function nativeAppearanceChanged(before,p,target){
 if(nativeCssChanged(before.css,p.custom_css))return true;
 // A native color-only theme can legitimately have the same CSS.
 const keys=Object.keys(colorMap).filter(k=>typeof target[k]==='string');
 return keys.length>0&&!colorProblem(target,p)&&keys.some(k=>normalizeColor(target[k])!==normalizeColor(before.colors?.[k]));
}

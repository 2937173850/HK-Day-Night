const colorKeys=["main_text_color","italics_text_color","underline_text_color","quote_text_color","blur_tint_color","chat_tint_color","user_mes_blur_tint_color","bot_mes_blur_tint_color","shadow_color","border_color"];
export function normalizeCss(v){return typeof v==='string'?v.replace(/\r\n?/g,'\n'):null;}
export function normalizeColor(v){return typeof v==='string'?v.replace(/\s+/g,'').toLowerCase():null;}
export function colorProblem(target,p){for(const k of colorKeys)if(typeof target[k]==='string'&&normalizeColor(target[k])!==normalizeColor(p[k]))return '主题颜色未应用：'+k;return '';}
export function themeProblem(target,p,styleText,styleActive,bodyColor){
 if(p.theme!==target.name)return '主题名称未切换';
 const color=colorProblem(target,p);if(color)return color;
 if(typeof target.custom_css!=='string')return '目标主题没有自定义 CSS';
 if(normalizeCss(p.custom_css)!==normalizeCss(target.custom_css))return '设置中的 CSS 未切换';
 if(normalizeCss(styleText)!==normalizeCss(target.custom_css)||(!styleActive&&target.custom_css.length>0))return '页面中的 CSS 未切换';
 if(typeof target.main_text_color==='string'&&normalizeColor(bodyColor)!==normalizeColor(target.main_text_color))return '页面中的主题颜色未切换';
 return '';
}

export function resolveAppliedTheme(target,before,p,styleText,styleActive,bodyColor){
 const known=typeof target.custom_css==='string';
 if(p.theme!==target.name)throw Error('原生主题名称未切换');
 const colors=colorProblem(target,p);if(colors)throw Error(colors);
 const css=known?target.custom_css:p.custom_css;
 if(typeof css!=='string')throw Error('原生切换后仍无法读取 CSS，请先在酒馆主题列表手动切换');
 if(!known&&before.name!==target.name&&normalizeCss(css)===normalizeCss(before.css))throw Error('原生主题已改名，但 CSS 没有变化；请先手动切换检查，或取消砚台的角色主题绑定');
 if(!known&&before.name===target.name&&!css.trim())throw Error('当前主题没有可校验的 CSS，请先手动选择该主题');
 const resolved={...target,custom_css:css};
 const err=themeProblem(resolved,p,styleText,styleActive,bodyColor);if(err)throw Error(err);
 return resolved;
}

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

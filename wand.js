export function ensureWandEntries(doc,menu,actions){
 if(!menu?.isConnected)return null;
 const id='hkd-wand-container';
 const existing=[...doc.querySelectorAll('[id="'+id+'"]')];
 let root=existing.find(n=>n.parentElement===menu);
 if(!root){root=doc.createElement('div');root.id=id;root.className='extension_container';menu.append(root);}
 for(const item of existing)if(item!==root)item.remove();
 const result={root};
 for(const [key,icon,handler] of [['switch','fa-right-left',actions.switch],['settings','fa-sliders',actions.settings]]){
  const rowId='hkd-wand-'+key;
  const rows=[...root.querySelectorAll('[id="'+rowId+'"]')];
  let row=rows.find(n=>n.parentElement===root);
  if(!row){row=doc.createElement('div');row.id=rowId;row.className='list-group-item flex-container flexGap5';row.setAttribute('role','button');row.tabIndex=0;const glyph=doc.createElement('i');glyph.className='fa-solid '+icon;glyph.setAttribute('aria-hidden','true');const label=doc.createElement('span');label.className='hkd-wand-label';row.append(glyph,label);root.append(row);}
  for(const other of rows)if(other!==row)other.remove();
  // Let the native HTML click handler close the menu. Do not toggle it separately.
  row.onclick=e=>{e.preventDefault();if(row.getAttribute('aria-disabled')!=='true')handler();};
  row.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();row.click();}};
  result[key]=row;
 }
 return result;
}
export function wandState({avatar,enabled,binding,active,lastMode,busy}){
 const showSwitch=!!avatar&&!!binding&&enabled!==false;
 const next=binding?(active===binding.dayTheme?'night':active===binding.nightTheme?'day':lastMode==='night'?'night':'day'):null;
 const target=next==='day'?binding?.dayTheme:next==='night'?binding?.nightTheme:null;
 return {showSwitch,showSettings:true,disabled:!!busy||!avatar,switchLabel:target?'切换美化 · '+target:'切换美化',settingsLabel:binding?'港島日月 · 修改／重新绑定':'港島日月 · 绑定两套美化'};
}

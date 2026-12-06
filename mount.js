export function ensureSettingsButton(doc, current, parent, onClick){
 const existing=[...doc.querySelectorAll('[id="hkd-settings-button"]')];
 // st-mate may move the existing button into a different connected settings panel.
 // Its original parent is not a reliable indication of whether it exists.
 let button=current?.isConnected&&existing.includes(current)?current:existing[0];
 if(!button&&parent?.isConnected){
  button=doc.createElement('button');
  button.type='button';button.id='hkd-settings-button';button.className='menu_button';
  button.textContent='港島日月 · 修改／重新绑定';
  button.onclick=onClick;
  parent.append(button);
 }
 if(button)button.onclick=onClick;
 for(const duplicate of existing)if(duplicate!==button)duplicate.remove();
 return button;
}

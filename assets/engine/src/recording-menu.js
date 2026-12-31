'use strict';

// Only label fields in recognized Screen Studio recording menus are eligible.
// No command is executed here. Items for real apps and devices keep their names.
function translateMenu(menu,words) {
  if(!Array.isArray(menu)||!menu.length)return menu;
  const norm=s=>typeof s==='string'?s.replace(/’/g,"'"):'';
  const has=s=>menu.some(m=>norm(m?.label)===s);
  const head=s=>menu.some(m=>(m?.type==='header'||m?.isSectionHeader)&&m.label===s);
  const gear=head('Before Recording')&&head('While Recording')&&has('Countdown');
  const sound=menu[0]?.label==='Record system audio'||
    /^Can't record system audio \(/.test(norm(menu[0]?.label));
  const camera=has("Don't record camera")||has("Don't record webcam")||
    (has('Show camera preview')&&has('Max resolution'));
  const mic=has("Don't record microphone");
  if(!(gear||sound||camera||mic))return menu;
  const read=k=>Object.hasOwn(words,k)&&typeof words[k]==='string'?words[k]:null;
  const lookup=s=>read('Recording menu / '+s)||read(s);
  function translated(label){
    const s=norm(label);
    const os=s.match(/^Can't record system audio \(macOS ([0-9.]+)\+\)$/);
    if(os)return (lookup("Can't record system audio (macOS {n}+)")||s).replace('{n}',os[1]);
    return lookup(s)||label;
  }
  const end=menu.findIndex(m=>m?.type==='header'||m?.isSectionHeader);
  const lastDisable=menu.reduce((pos,m,i)=>/^Don't record (camera|webcam|microphone)$/.test(norm(m?.label))?i:pos,-1);
  function item(m,index) {
    if(!m||typeof m!=='object'||m.fileIconPath)return m;
    const s=norm(m.label);
    if(sound&&end>=0&&index>end)return m;
    const copy={...m};
    if((mic||camera)&&m.badge==='Default')copy.badge=translated('Default');
    const fixed=gear || (sound&&(['Record system audio','From all apps','Apps','Enable modern recording engine'].includes(s)||s.startsWith("Can't record system audio ("))) ||
      ((mic||camera)&&((index===lastDisable&&lastDisable>=0)||
      (index>lastDisable&&['Show camera preview','Max resolution'].includes(s))));
    if(fixed&&s)copy.label=translated(m.label);
    if(gear)for(const k of ['options','submenu','items'])if(Array.isArray(m[k]))copy[k]=m[k].map(item);
    return copy;
  }
  return menu.map(item);
}

// The official renderer owns the client. Use its shared menu formatting boundary
// for both the first draw and live refresh, independent of the React component tree.
function install(expected,words,translate) {
  if(self!==top||self.origin!=='file://'||document.baseURI!==expected||
     location.href.split(/[?#]/)[0]!==expected)return false;
  try{
    const client=self.bridge?.client;
    const original=client?.mutation;
    const marker=Symbol.for('chenshao.screenstudio.recordingMenu.v2');
    if(typeof original!=='function')return false;
    if(original[marker])return true;
    function localized(...args){
      if(args[0]==='contextMenu.popUp'||args[0]==='contextMenu.update'){
        try{
          const input=args[1],items=input?.items;
          const changed=translate(items,words);
          if(changed!==items)args[1]={...input,items:changed};
        }catch{ /* Preserve original action if the menu format changes. */ }
      }
      return Reflect.apply(original,this,args);
    }
    Object.defineProperty(localized,marker,{value:true});
    client.mutation=localized;
    return client.mutation===localized;
  }catch{return false;}
}
function menuSource(expected,words) {
  return '('+install.toString()+')('+JSON.stringify(expected)+',JSON.parse('+JSON.stringify(JSON.stringify(words))+'),('+translateMenu.toString()+'))';
}
module.exports={menuSource,translateMenu};

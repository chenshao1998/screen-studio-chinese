'use strict';
// Run inside the verified local Screen Studio main process. Only fixed UI strings.
function install({Menu,dialog},words){
 const mark=Symbol.for('chenshao.screenstudio.native.v1');
 const norm=x=>typeof x==='string'?x.replace(/…/g,'...').replace(/’/g,"'"):'';
 const table=new Map(Object.entries(words).filter(([k,v])=>k.startsWith('Native / ')&&typeof v==='string').map(([k,v])=>[norm(k.slice(9)),v]));
 const tr=x=>table.get(norm(x))||x;
 const roles={filemenu:'File',editmenu:'Edit',viewmenu:'View',windowmenu:'Window',window:'Window',help:'Help',minimize:'Minimize',zoom:'Zoom',front:'Bring All to Front',close:'Close Window',cut:'Cut',copy:'Copy',paste:'Paste',pasteandmatchstyle:'Paste and Match Style',delete:'Delete',selectall:'Select All',undo:'Undo',redo:'Redo',about:'About Screen Studio',quit:'Quit Screen Studio',hide:'Hide Screen Studio',hideothers:'Hide Others',unhide:'Show All',startspeaking:'Start Speaking',stopspeaking:'Stop Speaking'};
 const role=o=>String(o?.role||'').toLowerCase();
 const label=o=>o?.label||roles[role(o)];
 function menus(items,depth=0){
  if(!Array.isArray(items)||depth>4)return items;
  return items.map(o=>{
   if(!o||Object.getPrototypeOf(o)!==Object.prototype||o.type==='separator')return o;
   const name=label(o),copy={...o};
   if(name&&tr(name)!==name)copy.label=tr(name);
   // Never translate file names, device names or window titles.
   if(Array.isArray(o.submenu)&&!['open recent','open recent clipboard exports'].includes(norm(name).toLowerCase())&&role(o)!=='recentdocuments')
    copy.submenu=menus(o.submenu,depth+1);
   return copy;
  });
 }
 function wrap(obj,key,edit){
  const fn=obj[key];if(typeof fn!=='function'||fn[mark])return;
  function localized(...args){
   try{args=edit(args)}catch{}
   return Reflect.apply(fn,this,args);
  }
  Object.defineProperty(localized,mark,{value:true});obj[key]=localized;
 }
 wrap(Menu,'buildFromTemplate',args=>{
  const t=args[0];
  if(Array.isArray(t)&&t.some(i=>label(i)==='Record')&&t.some(i=>['File','View','Window'].includes(label(i))))return [menus(t),...args.slice(1)];
  return args;
 });
 for(const key of ['showSaveDialog','showSaveDialogSync','showMessageBox','showMessageBoxSync']){
  wrap(dialog,key,args=>{
   const i=args.length-1,o=args[i];if(!o||typeof o!=='object')return args;
   if(key.startsWith('showSave')){
    if([o.title,o.message].includes('Where to save new recording export?')&&o.buttonLabel==='Save')args[i]={...o,buttonLabel:tr('Save')};
   }else if(Array.isArray(o.buttons)&&o.buttons.includes('Save and close')&&o.buttons.includes('Cancel')&&
      o.buttons.every(k=>['Save and close','Cancel','Delete and close','Close without saving'].includes(k))){
    const copy={...o,buttons:o.buttons.map(tr)};
    for(const k of ['message','detail','title'])if(typeof o[k]==='string')copy[k]=tr(o[k]);
    args[i]=copy;
   }
   return args;
  });
 }
 return !!Menu.buildFromTemplate[mark]&&!!dialog.showSaveDialog[mark]&&!!dialog.showMessageBox[mark];
}
module.exports={install};

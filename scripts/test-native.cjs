'use strict';
const assert=require('node:assert/strict');
const src='../assets/engine/src/',{install}=require(src+'native-ui'),{words}=require(src+'pack').bundled();
const same=(...args)=>args;
const Menu={buildFromTemplate:t=>t},dialog={showMessageBox:same,showMessageBoxSync:same,showSaveDialog:same,showSaveDialogSync:same};
const main=[{label:'File',submenu:[{label:'Open recent',submenu:[{label:'Record'}]}]},{label:'Record',submenu:[{label:'New recording…',click:same,accelerator:'Cmd+R',enabled:false},{label:'Record display'},{label:'Record window'},{label:'Record area'},{label:'After Recording'},{label:'Stop recording'}]},{label:'Window',submenu:[{label:'Close Window'},{label:'Reset windows positions'}]},{label:'View',submenu:[{label:'Show recording widget'}]}];
assert(install({Menu,dialog},words));
const fn=Menu.buildFromTemplate;
assert(install({Menu,dialog},words));assert.equal(Menu.buildFromTemplate,fn);
assert.deepEqual(fn(main).map(i=>i.label),['文件','录制','窗口','显示']);
assert.equal(fn(main)[0].submenu[0].submenu[0].label,'Record');
assert.deepEqual(fn(main)[1].submenu.map(x=>x.label),['新建录制…','录制屏幕','录制窗口','录制区域','录制后','结束录制']);
assert.deepEqual(fn(main)[1].submenu[0],{...main[1].submenu[0],label:'新建录制…'});
assert.deepEqual(fn(main)[2].submenu.map(x=>x.label),['关闭窗口','重置窗口位置']);
assert.equal(fn(main)[3].submenu[0].label,'显示录制控制条');
assert.equal(fn([{label:'Record'}])[0].label,'Record');
const owner={},save=Object.freeze({message:'Where to save new recording export?',buttonLabel:'Save',defaultPath:'/tmp/Save.mp4',filters:[{name:'File',extensions:['mp4']}]});
const box=Object.freeze({message:'Do you want to save your project before closing or delete it?',buttons:Object.freeze(['Save and close','Delete and close','Cancel']),cancelId:2,defaultId:0});
for(const suffix of ['','Sync']){
 const file=dialog['showSaveDialog'+suffix],ask=dialog['showMessageBox'+suffix];
 assert.deepEqual(file(owner,save),[owner,{...save,buttonLabel:'保存'}]);
 assert.deepEqual(ask(box),[{...box,message:'关闭前要保存此项目，还是删除它？',buttons:['保存并关闭','删除并关闭','取消']}]);
 assert.equal(ask(owner,box)[0],owner);
 const other={title:'Save',buttonLabel:'Save',buttons:['Delete','Cancel']};
 assert.equal(file(other)[0],other);assert.equal(ask(other)[0],other);
}
console.log('原生菜单、对话框、英文导出标题例外、回调、路径及取消索引均通过');

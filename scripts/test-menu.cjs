'use strict';
const assert=require('node:assert/strict');
const root='../assets/engine/src/';
const {translateMenu,menuSource}=require(root+'recording-menu');
const {words}=require(root+'pack').bundled();
const section=label=>({label,isSectionHeader:true});
let calls=0;
const callback=()=>{calls++};
const menu=[
 section('Before Recording'),
 {type:'segmented',label:'Countdown',options:['Off','3s','5s','10s'].map((label,i)=>({label,isSelected:!i,onSelect:callback}))},
 section('While Recording'),
 ...['Hide Desktop Icons','Hide Dock Icon','Highlight Recorded Area','Show Speaker Notes'].map((label,i)=>({type:'toggle',label,value:!!i,onChange:callback})),
 section('After Recording'),{type:'toggle',label:'Open Quick Share Widget',value:true,onChange:callback},
 {label:'Advanced',submenu:[section('Recording Engine'),...['Use Modern Engine If Available','Force Modern Engine','Force Legacy Engine'].map((label,i)=>({label,checked:!i,hidden:i===1,onClick:callback}))]},
 {label:'Settings…',shortcut:'Command+,',onClick:callback}
];
const freeze=m=>{for(const v of Object.values(m))if(v&&typeof v==='object')freeze(v);Object.freeze(m)};
freeze(menu);
const translated=translateMenu(menu,words);
function check(items,original){
 assert.equal(items.length,original.length);
 items.forEach((item,i)=>{
   const o=original[i];
   assert.match(item.label,/[一-龥]/);
   assert.deepEqual(Object.keys(item),Object.keys(o));
   for(const k of Object.keys(o)){
     if(k==='options'||k==='submenu')check(item[k],o[k]);
     else if(k!=='label')assert.equal(item[k],o[k]);
   }
 });
}
check(translated,menu);
assert.equal(calls,0);
const other=menu.slice(1);
assert.equal(translateMenu(other,words),other);
assert.equal(translateMenu(menu.concat({label:'Unlisted test label xyz'}),words).at(-1).label,'Unlisted test label xyz');
const vm=require('node:vm');
const expected='file:///example/index.html';
let last,invocations=0;
const client={mutation(...args){assert.equal(this,client);last=args;invocations++;return 'original'}};
const w={origin:'file://',bridge:{client}};
const context={self:w,top:w,document:{baseURI:expected},location:{href:expected+'#picker'}};
const custom={...words,'Recording menu / Countdown':'测试倒计时'};
const install=()=>vm.runInNewContext(menuSource(expected,custom),context);
assert.equal(vm.runInNewContext(menuSource(expected+'x',custom),context),false);
assert.equal(install(),true);
const wrapper=client.mutation;
assert.equal(install(),true);
assert.equal(client.mutation,wrapper);
const mic=[{type:'command',label:'Camera',badge:'Default',isChecked:true,key:'test'},{type:'meter',value:.25},{type:'command',label:"Don't record microphone",isChecked:false}];
const camera=[{label:'Window',badge:'Default'},{label:"Don't record camera"},{type:'toggle',label:'Show camera preview',isOn:true},{type:'segmented',label:'Max resolution',options:[{label:'4K',isSelected:true}]}];
const sound=[{type:'toggle',label:'Record system audio',isOn:true},{label:'From all apps',isOn:true},{type:'header',label:'Apps'},{type:'toggle',label:'Apps',fileIconPath:'/tmp/test',isEnabled:false},{label:'From all apps'}];
const opts={anchor:{x:1,y:1},menuId:'test',signal:{},onEvent:callback};
for(const a of [mic,camera,sound])freeze(a);
for(const method of ['contextMenu.popUp','contextMenu.update']){
 function render(items){
    const before=invocations;
    assert.equal(client.mutation(method,{...opts,items},opts),'original');
    assert.equal(invocations,before+1);
    assert.equal(last[0],method);assert.equal(last[2],opts);
    for(const [k,v] of Object.entries(opts))assert.equal(last[1][k],v);
    return last[1].items;
 }
 assert.equal(render(menu)[1].label,'测试倒计时');
 const a=render(mic),b=render(camera),c=render(sound);
 assert.equal(a[0].label,'Camera');assert.equal(a[0].badge,'默认');assert.equal(a[1].value,.25);assert.equal(a[2].label,'不录麦克风');
 assert.equal(b[0].label,'Window');assert.equal(b[1].label,'不录摄像头');assert.equal(b[2].label,'显示摄像头预览');assert.equal(b[2].isOn,true);assert.equal(b[3].label,'最高分辨率');assert.equal(b[3].options,camera[3].options);
 assert.equal(c[0].label,'录制系统声音');assert.equal(c[1].label,words['Recording menu / From all apps']||words['From all apps']);assert.equal(c[2].label,words['Recording menu / Apps']||words.Apps);assert.equal(c[3],sound[3]);assert.equal(c[4],sound[4]);
 assert.equal(render(sound.slice(0,1))[0].label,'录制系统声音');
 assert.equal(render([{label:"Can't record system audio (macOS 13.0+)"}])[0].label,'录制系统声音需要 macOS 13.0 或更高版本');
 assert.equal(render(other),other);assert.equal(render(null),null);
}
client.mutation('unrelated',{items:menu});assert.equal(last[1].items,menu);
assert.equal(calls,0);
console.log('通过 19 项齿轮菜单、麦克风、摄像头、系统声音、应用名与设备名保护、实时刷新、参数和回调不变。');

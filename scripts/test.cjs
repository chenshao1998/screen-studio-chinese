'use strict';
const assert = require('node:assert/strict');
const {JSDOM}=require('jsdom');
const path=require('path');
const root=process.argv.includes('--installed')?path.join(require('os').homedir(),'Applications/Screen Studio 中文版.app/Contents/Resources/src'):path.resolve(__dirname,'../assets/engine/src');
const packs=require(root+'/pack.js');
const {words:dictionary,templates}=process.argv.includes('--installed')?packs.current():packs.bundled();
const translate=require(root+'/translate.js');
const url='file:///Applications/Screen%20Studio.app/Contents/Resources/app.asar/dist/index.html';
const dom=new JSDOM('<body class="desktop child-window"><div id="label">Window</div><input placeholder="Search projects" value="Window"><textarea>Export</textarea><code>General</code><div contenteditable="true">General</div><div class="sc-omzgq2-0">Export</div><span data-transcript>Window</span><span data-caption>Recording</span><p>~/Screen Studio Projects</p></body>',{runScripts:'outside-only'});
const w=dom.window,d=w.document;
const engine=w.eval('('+translate.toString()+')');
Object.defineProperty(w,'origin',{value:'file://'});
Object.defineProperty(d,'baseURI',{value:url});
assert.equal(engine(dictionary,url,templates),false);
w.opener={};
assert.equal(engine(dictionary,url+'x'),false);
assert.equal(engine(dictionary,url,templates),true);
assert.equal(engine(dictionary,url,templates),true);
const find=s=>d.querySelector(s);
assert.equal(find('#label').textContent,'窗口');
assert.equal(find('input').placeholder,'搜索项目');
assert.equal(find('input').value,'Window');
for(const [selector,expected] of [['textarea','Export'],['code','General'],['[contenteditable]','General'],['.sc-omzgq2-0','Export'],['[data-transcript]','Window'],['[data-caption]','Recording'],['p','~/Screen Studio Projects']])assert.equal(find(selector).textContent,expected);
for(const [msg,expected] of [['Allow Screen Recording','允许录制屏幕'],['Screen Recording enabled','已允许屏幕录制'],['Allow Accessibility access','允许辅助功能访问'],['Accessibility access enabled','已允许辅助功能访问']]){
 const b=d.createElement('button');
 b.setAttribute('aria-pressed',msg.includes('enabled')?'true':'false');
 b.disabled=msg.includes('enabled');
 b.textContent=msg;
 d.body.append(b);
 setImmediate(()=>{
   assert.equal(b.textContent,expected);
   assert.equal(b.disabled,msg.includes('enabled'));
   assert.equal(b.getAttribute('aria-pressed'),msg.includes('enabled')?'true':'false');
 });
}
for(const [en,zh] of [["We've sent you a verification code via email. Please enter it below.","验证码已发送至你的邮箱，请在下方输入。"],['Sound from 1 app' ,'录制 1 个应用的声音'],['Sound from 12 apps','录制 12 个应用的声音'],['Sound from Zoom apps','Sound from Zoom apps']]){
 const label=d.createElement('div');label.textContent=en;d.body.append(label);
 setImmediate(()=>assert.equal(label.textContent,zh));
}
find('#label').firstChild.data='Timeline zoom — 3 seconds visible';
find('input').title='Settings…';
d.body.insertAdjacentHTML('beforeend','<section>Quick export</section>');
setImmediate(()=>{
 assert.equal(find('#label').textContent,'时间线缩放 · 可见 3 秒');
 assert.equal(find('input').title,'设置…');
 assert.equal(find('section').textContent,'快速导出');
 for(const [a,b] of Object.entries(dictionary))assert.ok(a.trim()&&b.trim()&&/[\u4e00-\u9fff]/.test(b),a);
 console.log('通过，词典条目',Object.keys(dictionary).length);
 w.close();
});

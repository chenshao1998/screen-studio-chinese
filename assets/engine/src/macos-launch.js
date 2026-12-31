'use strict';

const fs = require('fs');
const os = require('os');
const path = require('path');
const { execFileSync, spawn } = require('child_process');
const { EventEmitter } = require('events');

const {pathToFileURL}=require('url');
const translate=require('./translate');
const {words,templates}=require('./pack').load();
const SIGNATURE='identifier "com.timpler.screenstudio" and anchor apple generic and certificate leaf[subject.OU] = "SXF593CX2N"';
function resolveMacApp(appPath) {
  const paths=['/Applications/Screen Studio.app',path.join(os.homedir(),'Applications/Screen Studio.app')].filter(p=>fs.existsSync(p));
  if(paths.length!==1||appPath&&appPath!==paths[0])throw new Error('请确认唯一的正式版安装位置。');
  return paths[0];
}

function verifyOfficialApp(app, run = execFileSync) {
  const options = { stdio: 'ignore', timeout: 30000 };
  try {
    run('/usr/bin/codesign', ['--verify', '--deep', '--strict', '-R=' + SIGNATURE, app], options);
    run('/usr/sbin/spctl', ['--assess', '--type', 'execute', app], options);
  } catch (_) {
    throw new Error('应用无法通过 Screen Studio 原版签名与 macOS 安全检查。请确认应用路径，或从 Screen Studio 官网安装完整原版后重试。');
  }
}

function connectPipe(input, output) {
  const pending = new Map();
  const events = new EventEmitter();
  let id = 0;
  let failure;
  let buffer = '';
  const onData = data => {
    if (failure) return;
    buffer += data;
    let boundary;
    while ((boundary = buffer.indexOf('\0')) !== -1) {
      const message = buffer.slice(0, boundary);
      buffer = buffer.slice(boundary + 1);
      let reply;
      try { reply = JSON.parse(message); } catch (_) { close(); return; }
      if (!reply || typeof reply !== 'object') { close(); return; }
      if (reply.id !== undefined) {
        pending.get(reply.id)?.(reply.error && new Error(reply.error.message), reply.result);
      } else if (reply.method) {
        events.emit('message', reply);
      }
    }
    if (buffer.length > 8 * 1024 * 1024) close();
  };
  const close = () => {
    if (failure) return;
    failure = new Error('Screen Studio 的本地调试连接已关闭。');
    buffer = '';
    input.off?.('error', close);
    output.off?.('error', close);
    output.off?.('end', close);
    output.off?.('data', onData);
    for (const finish of Array.from(pending.values())) finish(failure);
    events.emit('disconnect', failure);
  };
  input.on('error', close);
  output.on('error', close);
  output.once('end', close);
  output.setEncoding('utf8').on('data', onData);
  const send = (method, params = {}, sessionId, timeoutMs = 6000) => new Promise((resolve, reject) => {
    if (failure) return reject(failure);
    const request = ++id;
    const finish = (error, result) => {
      clearTimeout(timer);
      pending.delete(request);
      if (error) reject(error);
      else resolve(result);
    };
    const timer = setTimeout(() => finish(new Error('连接 Screen Studio 超时。')), timeoutMs);
    pending.set(request, finish);
    try {
      input.write(JSON.stringify({ id: request, method, params, sessionId }) + '\0');
    } catch (err) {
      finish(err);
    }
  });
  return { send, events, close };
}

function monitorWindows(send,events,onReady,onError) {
  const expected=pathToFileURL(path.join(resolveMacApp(),'Contents/Resources/app.asar/dist/index.html')).href;
  const expression='('+translate.toString()+')('+JSON.stringify(words)+','+JSON.stringify(expected)+','+JSON.stringify(templates)+')';
  const menu=require('./recording-menu').menuSource(expected,words);
  const seen=new Map();
  async function attach(t){
    if(t.type!=='page'||seen.has(t.targetId))return;
    // Install menu translation in the owning local document. Objects created
    // in a child window cannot reliably be serialized by the parent client.
    const native=t.url.split(/[?#]/)[0]===expected;
    if(!native&&(t.url!=='about:blank'||!t.openerId))return;
    const id=t.targetId;
    seen.set(id,null);
    try{
      const {sessionId:s}=await send('Target.attachToTarget',{targetId:id,flatten:true});
      if(!seen.has(id))return;
      seen.set(id,s);

      for(const ms of [0,70,180,500,1200,2500,5000]){
        if(ms)await new Promise(r=>setTimeout(r,ms));
        if(seen.get(id)!==s)return;
        const {frameTree:{frame}}=await send('Page.getFrameTree',{},s);
        if(native){
          if(frame.url.split(/[?#]/)[0]!==expected)continue;
          const r=await send('Runtime.evaluate',{expression:menu,returnByValue:true},s);
          if(r.result?.value===true)return;
          continue;
        }
        if(frame.url!=='about:blank')break;
        const {executionContextId:contextId}=await send('Page.createIsolatedWorld',{frameId:frame.id,worldName:'Screen Studio zh'},s);
        const probe=await send('Runtime.evaluate',{expression:'document.baseURI === '+JSON.stringify(expected)+' && !!document.body?.classList.contains("child-window")',contextId},s);
        if(!probe.result?.value)continue;
        const reply=await send('Runtime.evaluate',{expression,contextId,returnByValue:true},s);
        if(reply.result?.value===true){onReady();return;}
      }
      if(!native)onError();
    }catch(err){if(seen.has(id))onError(err);}
  }
  events.on('message',({method,params:p})=>{
    if(method==='Target.targetCreated'||method==='Target.targetInfoChanged')void attach(p.targetInfo);
    if(method==='Target.targetDestroyed')seen.delete(p.targetId);
  });
}
module.exports={monitorWindows,connectPipe,verifyOfficialApp,resolveMacApp};

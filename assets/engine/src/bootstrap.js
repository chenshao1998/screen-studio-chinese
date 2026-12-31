'use strict';
const {install}=require('./native-ui');
const flags=['--inspect-brk=127.0.0.1:0','--inspect-publish-uid=stderr'];
// Bind only to the fresh child's own ephemeral loopback URL. No discovery,
// external scripts, saved endpoint, persistent listener or arbitrary commands.
function start(child,words){
 const data=Object.fromEntries(Object.entries(words).filter(([k])=>k.startsWith('Native / ')));
 const code='(()=>{if(process.pid!=='+child.pid+'||process.type!=="browser")return false;const inspector=require("node:inspector");process.nextTick(()=>{inspector.close();if(!inspector.url())process.stderr.write("sszh-closed-"+process.pid+"!");});return ('+install.toString()+')(require("electron"),JSON.parse('+JSON.stringify(JSON.stringify(data))+'));})()';
 return new Promise((resolve,reject)=>{
  let confirmed=false,ws,buf='',done=false,paused=false;
  const timer=setTimeout(fail,7500);
  function finish(ok){
   if(done)return;done=true;clearTimeout(timer);
   child.stderr.off('data',listen);child.stderr.off('data',ack);child.off('exit',fail);child.stderr.resume();
   try{ws?.close()}catch{}
   if(ok)resolve();else reject(Error('原生中文启动检查失败'));
  }
  function fail(){finish(false)}
  function send(id,method,params={}){ws.send(JSON.stringify({id,method,params}))}
  function ack(b){
   buf=(buf+b.toString()).slice(-512);
   if(buf.includes('sszh-closed-'+child.pid+'!'))finish(true);
  }
  function listen(b){
   buf+=b.toString();
   const url=buf.match(/(?:^|\n)Debugger listening on (ws:\/\/127\.0\.0\.1:\d{1,5}\/[0-9a-f-]{36})\r?\n/);
   if(!url){if(buf.length>8192)fail();return}
   child.stderr.off('data',listen);buf='';
   child.stderr.on('data',ack);
   try{ws=new WebSocket(url[1])}catch{return fail()}
   ws.onerror=fail;ws.onclose=()=>{if(!confirmed)fail()};
   ws.onopen=()=>{send(1,'Debugger.enable');send(2,'Runtime.runIfWaitingForDebugger')};
   ws.onmessage=({data})=>{
    if(done)return;
    try{
     const v=JSON.parse(data);
     if(v.error)return fail();
     if(v.method==='Debugger.paused'&&!paused){
      paused=true;
      send(3,'Debugger.evaluateOnCallFrame',{callFrameId:v.params.callFrames[0].callFrameId,expression:code,returnByValue:true});
     }
     if(v.id===3){
      if(v.result?.result?.value!==true)return fail();
      send(4,'Debugger.resume');
     }
     if(v.id===4){confirmed=true;ws.close()}
    }catch{fail()}
   };
  }
  child.once('exit',fail);child.stderr.on('data',listen);
 });
}
module.exports={flags,start};

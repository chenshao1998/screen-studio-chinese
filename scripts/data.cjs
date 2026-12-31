'use strict';
const fs=require('node:fs'),path=require('node:path'),cp=require('node:child_process');
const lib=require('../assets/engine/src/pack');
const {dir,base,encode,decode,current,bundled,safeDir,safeRead,sum}=lib;
const active=path.join(dir,'active.json'),previous=path.join(dir,'previous.json');
function exists(f){try{fs.lstatSync(f);return true;}catch(err){if(err.code==='ENOENT')return false;throw err;}}
function writeFile(file,data){
  const tmp=fs.mkdtempSync(path.join(dir,'.stage-')),name=path.join(tmp,'content');
  try{
    fs.writeFileSync(name,data,{mode:0o600,flag:'wx'});
    decode(safeRead(name));
    fs.renameSync(name,file);
  }finally{
    if(exists(name))fs.unlinkSync(name);
    fs.rmdirSync(tmp);
  }
}
function put(mode){
  const next=mode==='update'?encode(bundled()):null;
  for(const folder of [base,dir]){
    if(!exists(folder))fs.mkdirSync(folder,{mode:0o700,recursive:true});
    safeDir(folder);
  }
  const lock=path.join(dir,'.write-lock');
  fs.mkdirSync(lock,{mode:0o700});
  try {
    const data=next??encode(decode(safeRead(previous)));
    const old=exists(active)?safeRead(active):null;
    if(old===data){console.log('中文数据已是目标版本，未写入。');return;}
    if(old!==null){
      let good=true;
      try{decode(old);}catch{good=false;}
      if(good)writeFile(previous,old);
      else fs.writeFileSync(path.join(dir,'damaged-'+Date.now()+'.bak'),old,{mode:0o600,flag:'wx'});
    }
    writeFile(active,data);
    if(encode(current())!==data)throw Error('中文数据写后检查失败');
    console.log('已切换中文数据，下一次启动生效。');
  }finally{fs.rmdirSync(lock);}
}
function status(){
  const expected=encode(bundled());
  let pack,source;
  try{pack=current();source='外置';}
  catch{pack=bundled();source=exists(active)?'外置异常，回退内置':'内置';}
  console.log(source,'版本',pack.version,'词条',Object.keys(pack.words).length,'规则',pack.templates.length,'摘要',sum(encode(pack)).slice(0,16));
  console.log(encode(pack)===expected?'与当前工程中文数据一致':'与当前工程中文数据不同');
  if(!exists(active)||source!=='外置')process.exitCode=3;
}
function permissions(){
  const f=path.join(base,'startup.json');
  try{
    safeDir(base);
    const {pid,screen,accessibility,at,microphone,camera}=JSON.parse(safeRead(f));
    if(!Number.isSafeInteger(pid)||pid<=0||typeof screen!=='boolean'||typeof accessibility!=='boolean')throw Error();
    const cmd=cp.execFileSync('/bin/ps',['-p',String(pid),'-o','comm='],{encoding:'utf8',stdio:['ignore','pipe','ignore']}).trim();
    if(cmd!==path.join(require('os').homedir(),'Applications/Screen Studio 中文版.app/Contents/MacOS/ZhLauncher'))throw Error();
    console.log('本次启动时的权限快照',new Date(at*1000).toLocaleString('zh-CN'),'屏幕录制',screen?'已允许':'未就绪','辅助功能',accessibility?'已允许':'未就绪');
    const states=new Map([['allowed','已允许'],['denied','未允许'],['restricted','受限'],['pending','尚未请求']]);
    console.log('启动时麦克风',states.get(microphone)||'待核对','摄像头',states.get(camera)||'待核对');
    if(!(screen&&accessibility))console.log('如刚授权，请正常退出后从中文入口再开并核对录制栏。');
  }catch{console.log('无当前中文进程的权限快照，不能据此判断授权。');}
}
try{
  switch(process.argv[2]){
    case 'update':case 'rollback':put(process.argv[2]);status();break;
    case 'status':status();permissions();break;
    default:throw Error('未知操作');
  }
}catch(err){console.error('未完成中文数据操作。',err.message);process.exitCode=1;}

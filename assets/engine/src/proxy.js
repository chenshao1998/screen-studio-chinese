'use strict';
const fs=require('node:fs'),path=require('node:path'),net=require('node:net');
const {base,safeDir}=require('./pack');
const file=path.join(base,'proxy.json'), backup=path.join(base,'proxy.previous.json');
const defaults={mode:'system',port:7897};
function validate(p) {
  if (!p || Object.keys(p).sort().join()!=='mode,port'||!['clash','system','direct'].includes(p.mode)||
      !Number.isInteger(p.port)||p.port<1||p.port>65535)throw Error('代理配置错误，请选择有效模式和 1–65535 的端口。');
  return {mode:p.mode,port:p.port};
}
function read(target=file){
  try{
    safeDir(base);
    const stat=fs.lstatSync(target);
    if(!stat.isFile()||stat.uid!==process.getuid()||(stat.mode&0o022)||stat.size>1024)throw Error('代理配置文件权限或大小异常。');
    return validate(JSON.parse(fs.readFileSync(target,'utf8')));
  }catch(err){
    if(err.code==='ENOENT'&&target===file)return {...defaults};
    throw Error('无法读取代理配置，请检查 proxy.json 或还原备份。');
  }
}
function write(target,value){
  const temp=fs.mkdtempSync(path.join(base,'.network-'));
  try {
    const f=path.join(temp,'config');
    fs.writeFileSync(f,JSON.stringify(validate(value),null,2)+'\n',{flag:'wx',mode:0o600});
    fs.renameSync(f,target);
  }finally{fs.rmSync(temp,{recursive:true,force:true});}
}
function save(p){
  p=validate(p);
  fs.mkdirSync(base,{recursive:true,mode:0o700});safeDir(base);
  const lock=path.join(base,'.proxy-lock');fs.mkdirSync(lock,{mode:0o700});
  try{
    if(fs.existsSync(file)){
      let prev;
      try{prev=read();}catch{
        const f=fs.lstatSync(file);
        if(!f.isFile()||f.uid!==process.getuid()||f.size>1024)throw Error('异常配置已保留，请检查后再试。');
        fs.copyFileSync(file,path.join(base,'proxy.invalid-'+Date.now()+'.bak'),fs.constants.COPYFILE_EXCL);
      }
      if(prev){
        if(prev.mode===p.mode&&prev.port===p.port)return prev;
        write(backup,prev);
      }
    }
    write(file,p);return read();
  }finally{fs.rmdirSync(lock);}
}
function options(value,parent) {
  const {mode,port}=validate(value);
  const env={...parent},args=[];
  for(const key of Object.keys(env))if(/^(?:https?_proxy|all_proxy|no_proxy|node_use_env_proxy)$/i.test(key))delete env[key];
  if(mode==='clash'){
    const proxy='http://127.0.0.1:'+port;
    const local='localhost,*.localhost,127.0.0.1,::1,[::1],*.local,10.0.0.0-10.255.255.255,172.16.0.0-172.31.255.255,192.168.0.0-192.168.255.255';
    Object.assign(env,{NODE_USE_ENV_PROXY:'1',HTTPS_PROXY:proxy,https_proxy:proxy,HTTP_PROXY:proxy,http_proxy:proxy,NO_PROXY:local,no_proxy:local});
    args.push('--proxy-server='+proxy,'--proxy-bypass-list=<local>;localhost;*.localhost;127.0.0.0/8;[::1];*.local;10.0.0.0/8;172.16.0.0/12;192.168.0.0/16');
  }else if(mode==='direct')args.push('--no-proxy-server');
  return {env,args};
}
function available(p) {
  if(p.mode!=='clash')return Promise.resolve(true);
  return new Promise(resolve=>{
    const s=net.connect({host:'127.0.0.1',port:p.port});
    function finish(ok){s.destroy();resolve(ok);}
    s.setTimeout(1300,()=>finish(false));
    s.once('connect',()=>finish(true));s.once('error',()=>finish(false));
  });
}
module.exports={read,save,options,validate,available};
if(require.main===module)(async()=>{
  const [cmd='status',port,...rest]=process.argv.slice(2);
  if(rest.length||port!==undefined&&!/^[1-9]\d{0,4}$/.test(port))throw Error('请输入端口数字。');
  let p;
  if(cmd==='restore')p=save(read(backup));
  else if(cmd==='status'||cmd==='get')p=read();
  else p=save({mode:cmd,port:port===undefined?read().port:Number(port)});
  if(cmd==='get'){console.log(p.mode,p.port);return;}
  console.log('网络模式',({clash:'Clash · 127.0.0.1:'+p.port,system:'跟随系统',direct:'直连'})[p.mode]);
  if(p.mode==='clash')console.log(await available(p)?'本机代理端口可连接':'端口不可达，请检查 Clash 或端口设置。');
  if(cmd!=='status')console.log('已保存，下次从中文入口启动生效。');
})().catch(err=>{console.error(err.message);process.exitCode=1;});

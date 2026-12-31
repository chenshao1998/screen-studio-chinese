'use strict';
const assert=require('node:assert/strict');
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),net=require('node:net');
const {execFileSync}=require('node:child_process');
const {PassThrough}=require('node:stream');
const {EventEmitter}=require('node:events');
const launcher=process.argv[2]||path.join(os.homedir(),'Applications/Screen Studio 中文版.app');
const tmp=fs.mkdtempSync(path.join(os.tmpdir(),'sszh-proxy-'));
const app=path.join(tmp,'Applications','Screen Studio 中文版.app');
const test=async()=>{
  process.env.HOME=tmp;
  fs.mkdirSync(path.dirname(app),{recursive:true});
  execFileSync('/usr/bin/ditto',[launcher,app]);
  const r=path.join(app,'Contents/Resources');
  const proxy=require(r+'/src/proxy.js');
  const {runLauncherHelper}=require(r+'/helper.js');
  const run=(...args)=>execFileSync('/bin/zsh',[path.join(__dirname,'localize.sh'),...args],{encoding:'utf8',stdio:'pipe'});
  const hash=()=>execFileSync('/bin/zsh',['-c','shasum -a 256 **/*(.D)'],{cwd:app,encoding:'utf8'});
  const original=hash();
  run('--update');
  const data=path.join(tmp,'Library/Application Support/Chenshao Screen Studio/Translations/active.json');
  const words=fs.readFileSync(data,'utf8');
  const envOriginal=JSON.stringify(process.env);
  async function probe(){
    let params=null;
    await runLauncherHelper({
      resolveMacApp:()=>'/Applications/Screen Studio.app',verifyOfficialApp:()=>{},
      connectPipe:()=>({send:async()=>{},events:new EventEmitter(),close(){}}),
      monitorWindows:(a,b,ready)=>ready(),
      spawn:(file,args,{env})=>{
        params={file,args,env};
        const child=Object.assign(new EventEmitter(),{stdio:[null,null,null,new PassThrough(),new PassThrough()]});
        setImmediate(()=>child.emit('exit',0));
        return child;
      },stdout:{write(){}},stderr:{write(){}}
    });return params;
  }
  const server=net.createServer(c=>c.end());
  await new Promise(r=>server.listen(0,'127.0.0.1',r));
  const port=server.address().port;
  try {
    run('--proxy','clash',String(port));
    const x=await probe(),addr='http://127.0.0.1:'+port;
    assert(x.args.includes('--proxy-server='+addr));
    assert(x.args.some(s=>s.startsWith('--proxy-bypass-list=')&&s.includes('localhost')));
    assert.equal(x.env.NODE_USE_ENV_PROXY,'1');
    assert.equal(x.env.HTTPS_PROXY,addr);assert.equal(x.env.http_proxy,addr);
    assert(x.env.NO_PROXY.includes('127.0.0.1'));
    assert.equal(JSON.stringify(process.env),envOriginal);
    assert.throws(()=>run('--proxy','clash','0'));
    assert.throws(()=>run('--proxy','clash','65536'));
    assert.throws(()=>run('--proxy','clash','1234 --other'));
    assert.equal(proxy.read().port,port);
    run('--proxy','direct');
    const y=await probe();assert(y.args.includes('--no-proxy-server'));assert.equal(y.env.HTTPS_PROXY,undefined);
    run('--proxy','system');
    const z=await probe();assert.deepEqual(z.args,[...require(r+'/src/bootstrap').flags,'--remote-debugging-pipe']);assert.equal(z.env.HTTP_PROXY,undefined);
    run('--proxy','restore');assert.equal(proxy.read().mode,'direct');
  }finally{server.close();}
  proxy.save({mode:'clash',port});
  assert.equal(await probe(),null);
  assert.equal(words,fs.readFileSync(data,'utf8'));
  const file=path.join(tmp,'Library/Application Support/Chenshao Screen Studio/proxy.json');
  const raw=fs.readFileSync(file,'utf8');
  run('--install');assert.equal(raw,fs.readFileSync(file,'utf8'));
  fs.writeFileSync(file,'{"mode":"clash","port":1234,"host":"example.invalid"}');assert.equal(await probe(),null);
  assert.equal(hash(),original);
  execFileSync('/usr/bin/codesign',['--verify','--deep','--strict',app]);
  console.log('通过：Clash 端口与进程参数、直连、跟随系统、恢复、错误端口、拒绝远端主机、端口离线、词典和代理独立、安装文件不变。');
};
test().catch(e=>{console.error(e.message);process.exitCode=1;}).finally(()=>fs.rmSync(tmp,{recursive:true,force:true}));

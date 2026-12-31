'use strict';
// Only strings and numeric templates travel outside the signed launcher.
const fs=require('node:fs'), os=require('node:os'), path=require('node:path');
const {createHash}=require('node:crypto');
const base=path.join(os.homedir(),'Library/Application Support/Chenshao Screen Studio');
const dir=path.join(base,'Translations');
const maxBytes=2*1024*1024;
const sum=text=>createHash('sha256').update(text).digest('hex');
function check(ok){ if(!ok)throw Error('中文数据格式或校验值异常'); }
function safeRead(file){
  const stat=fs.lstatSync(file);
  check(stat.isFile()&&stat.size<=maxBytes);
  return fs.readFileSync(file,'utf8');
}
function safeDir(folder){
  const s=fs.lstatSync(folder);
  check(s.isDirectory()&&s.uid===process.getuid()&&(s.mode&0o022)===0);
}
function validate(data){
  check(data?.format===1&&typeof data.version==='string'&&/^\d+\.\d+\.\d+$/.test(data.version));
  check(Object.keys(data).sort().join()==='format,templates,version,words');
  const plain=o=>o && Object.getPrototypeOf(o)===Object.prototype;
  const label=s=>typeof s==='string' && s.trim()!=='' && s.length<=600 &&
    !/[\x00-\x1f\x7f\u202a-\u202e\u2066-\u2069]/.test(s);
  check(plain(data.words)&&Object.keys(data.words).length>0);
  for(const [a,b] of Object.entries(data.words)){
    check(label(a)&&label(b)&&!['__proto__','constructor','prototype'].includes(a)&&/[\u3400-\u9fff]/.test(b));
  }
  check(Array.isArray(data.templates)&&data.templates.length<=100);
  for(const pair of data.templates){
    check(Array.isArray(pair)&&pair.length===2&&pair.every(s=>label(s)&&s.split('{n}').length===2));
    check(/[a-z]/i.test(pair[0])&&/[\u3400-\u9fff]/.test(pair[1]));
  }
  return data;
}
function encode(data){
  const body=JSON.stringify(validate(data));
  const value=JSON.stringify({body,sha256:sum(body)})+'\n';
  check(Buffer.byteLength(value)<=maxBytes);
  return value;
}
function decode(value){
  const {body,sha256}=JSON.parse(value);
  check(typeof body==='string'&&sum(body)===sha256);
  return validate(JSON.parse(body));
}
function current(){
  safeDir(base);safeDir(dir);
  return decode(safeRead(path.join(dir,'active.json')));
}
function bundled(){
  return validate({format:1,version:JSON.parse(safeRead(path.join(__dirname,'pack-version.json'))).version,
    words:JSON.parse(safeRead(path.join(__dirname,'dictionary.json'))),
    templates:JSON.parse(safeRead(path.join(__dirname,'templates.json')))});
}
function load(){
  try{return current();}catch{ return bundled(); }
}
module.exports={base,dir,validate,encode,decode,bundled,current,load,safeRead,safeDir,sum};

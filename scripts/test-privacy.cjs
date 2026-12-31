'use strict';
const fs=require('node:fs'),os=require('node:os'),path=require('node:path'),assert=require('node:assert/strict');
const {execFileSync:run}=require('node:child_process');
const app=path.resolve(process.argv[2]||path.join(os.homedir(),'Applications/Screen Studio 中文版.app'));
const plist=p=>JSON.parse(run('/usr/bin/plutil',['-convert','json','-o','-',path.join(p,'Contents/Info.plist')]));
const check=(p,keys)=>{for(const k of keys)assert.ok(typeof p[k]==='string' && /[一-龥]/.test(p[k]),'未声明中文用途 '+k)};
run('/usr/bin/codesign',['--verify','--deep','--strict',app]);
const data=plist(app);
assert.equal(data.CFBundleIdentifier,'local.chenshao.screenstudio.zh-launcher');
const official=plist(require('../assets/engine/src/macos-launch').resolveMacApp());
const keys=[...new Set(['NSMicrophoneUsageDescription','NSCameraUsageDescription','NSAudioCaptureUsageDescription',...Object.keys(official).filter(k=>/^NS.*UsageDescription$/.test(k))])];
check(data,keys);
for(const k of keys){const bad={...data};delete bad[k];assert.throws(()=>check(bad,keys));}
console.log('与原版用途声明核对通过，缺失用途说明的负向测试通过',keys.join('、'));

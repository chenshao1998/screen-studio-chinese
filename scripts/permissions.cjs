'use strict';
// Read-only, on-demand diagnosis. Never change any macOS privacy setting.
const cp=require('node:child_process'),os=require('node:os'),path=require('node:path');
const bundle='local.chenshao.screenstudio.zh-launcher';
const app=path.join(os.homedir(),'Applications/Screen Studio 中文版.app');
const db='/Library/Application Support/com.apple.TCC/TCC.db';
const run=(bin,args)=>cp.execFileSync(bin,args,{encoding:'utf8',timeout:5000,stdio:['ignore','pipe','pipe']}).trim();
function classify(row,match){
  if(!row)return '未登记，请从当前中文版申请';
  if(row.includes('\n'))return '存在多条记录，需人工核对';
  if(row.startsWith('0:'))return '当前未允许，请在系统设置中确认';
  const result=/^2:FADE0C0000000028000000010000000800000014([A-F0-9]{40})$/.exec(row);
  if(!result)return '无法核实签名，请结合启动快照和实际窗口确认';
  return match(result[1])?'系统记录匹配当前签名':'系统记录与当前签名不匹配，单独开关可能无效';
}
function diagnose(){
  run('/usr/bin/codesign',['--verify','--deep','--strict','-R=identifier "'+bundle+'"',app]);
  const matches=hash=>{
    try{run('/usr/bin/codesign',['--verify','--strict','-R=cdhash H"'+hash+'"',app]);return true;}
    catch(e){if(e.status===3)return false;throw e;}
  };
  for(const [service,label] of [['ScreenCapture','录屏'],['Accessibility','辅助功能']]){
    try{
      const query="SELECT auth_value||':'||hex(csreq) FROM access WHERE client_type=0 AND client='"+bundle+"' AND service='kTCCService"+service+"';";
      const row=run('/usr/bin/sqlite3',['-readonly',db,query]);
      console.log(label,classify(row,matches));
    }catch{console.log(label,'无法只读核对，使用启动快照和真实窗口验证。');}
  }
}
if(require.main===module)diagnose();
module.exports={classify};

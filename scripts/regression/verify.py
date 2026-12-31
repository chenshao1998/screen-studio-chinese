"""Read only locally generated AV test projects. No playback, recording or uploads."""
import argparse, json, math, pathlib, re, shutil, subprocess as sp
import numpy as np
parser=argparse.ArgumentParser()
parser.add_argument("project",type=pathlib.Path)
parser.add_argument("export",type=pathlib.Path)
args=parser.parse_args()
ff=next((str(p) for root in [pathlib.Path("/Applications"),pathlib.Path.home()/"Applications"] for p in (root/"Screen Studio.app/Contents/Resources/app.asar.unpacked/bin").glob("ffmpeg-darwin-arm64") if p.is_file()),None) or shutil.which("ffmpeg")
if not ff: raise SystemExit("未找到 ffmpeg")
if args.project.suffix!='.screenstudio' or not args.project.is_dir() or not args.export.is_file() or args.export.suffix.lower()!='.mp4': raise SystemExit('需要本次实录的工程和导出的 MP4')
def read(f,*opts):
 return sp.check_output([ff,'-v','error','-nostdin','-xerror','-protocol_whitelist','file,crypto','-i',str(f.resolve()),*opts,'pipe:1'],timeout=90,stderr=sp.DEVNULL)
def db(x): return round(20*math.log10(max(1e-10,x)),1)
def check(ok,text):
 if not ok: raise SystemExit('需复核 · '+text)
def track(name):
 files=list(args.project.rglob('channel-*-'+name+'-0.m3u8'))
 check(len(files)==1 and not files[0].is_symlink(),'单次录制轨道 '+name)
 p=files[0]
 for line in p.read_text().splitlines():
  if not line or (line.startswith('#') and 'URI=' not in line):continue
  file=line.split('"')[1] if line.startswith('#EXT-X-MAP:URI="') else line
  check(bool(re.fullmatch(r'channel-[0-9]+-'+name+r'-0-[0-9]+\.(mp4|m4s)',file)) and not (p.parent/file).is_symlink(),'本地分段')
 return p
def audio(f,label):
 x=np.frombuffer(read(f,'-vn','-ar','12000','-ac','1','-f','f32le'),dtype='<f4').astype(float)
 check(len(x)>42000 and np.isfinite(x).all(),label+' 时长或波形')
 peak=db(np.max(abs(x)))
 check(peak>-85,label+' 静音')
 blocks=x[:len(x)//600*600].reshape(-1,600)
 v=abs(np.sum(blocks*np.exp(2j*np.pi*937*np.arange(600)/12000),axis=1))/300
 pulses=[(i,j) for i,j in np.where(np.diff(np.r_[0,v>v.max()*.45,0]))[0].reshape(-1,2) if j-i>=3]
 print(label,round(len(x)/12000,3),'秒',peak,'dBFS 峰值',len(pulses),'次测试音')
 if label!='麦克风':check(len(pulses)==4 and all(16<=b[0]-a[0]<=24 for a,b in zip(pulses,pulses[1:])),label+' 提示音')
 return x
def video(f,label):
 frames=np.frombuffer(read(f,'-an','-vf','scale=128:72,format=gray,settb=1/30,setpts=N','-r','30','-f','rawvideo'),dtype=np.uint8).reshape(-1,72,128)
 print(label,len(frames),'帧')
 check(len(frames)>30 and frames.std()>3 and frames.std(axis=0).mean()>.05,label+' 黑屏或静帧')
def flags(obj):
 if isinstance(obj,dict):
  for k,v in obj.items():
   if k in ('muteMicrophone','muteSystemAudio') and v is True:
    print('工程保存状态含静音项',k,'请与编辑器当前开关和成片核对')
   if isinstance(v,(dict,list)):flags(v)
 elif isinstance(obj,list):
  for item in obj:flags(item)
meta=args.project/'project.json'
if meta.is_file() and not meta.is_symlink() and meta.stat().st_size<5000000:
 flags(json.loads(meta.read_text()))
read(args.export,'-map','0:v:0','-map','0:a:0','-f','null')
video(track('display'),'窗口');video(track('webcam'),'摄像头');video(args.export,'导出')
m=audio(track('microphone'),'麦克风');s=audio(track('system-audio'),'系统声音');y=audio(args.export,'导出')
check(max(len(m),len(s),len(y))-min(len(m),len(s),len(y))<12000,'音轨时长差')
n=min(len(m),len(s),len(y))
a=np.column_stack((m[:n],s[:n]))
b=np.linalg.lstsq(a,y[:n],rcond=None)[0]
err=np.mean((y[:n]-(a*b).sum(axis=1))**2)**.5
print('两路混音拟合残差',db(err),'dBFS')
check(all(b>.02) and err<np.std(y[:n])*.3,'混音贡献或时间对齐，先在编辑器检查两项静音，再核对降噪与剪辑')
print('四路素材和 MP4 解码通过，另核对画中画、菜单、权限与进程。')

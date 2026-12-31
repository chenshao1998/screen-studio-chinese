import AppKit
final class Board:NSView {
 var start=Date()
 override var isFlipped:Bool{true}
 override func draw(_ rect:NSRect){
   let t=Date().timeIntervalSince(start)
   let c=NSColor(calibratedRed:0.17,green:0.9,blue:0.74,alpha:1)
   NSGradient(starting:NSColor(calibratedRed:0.055,green:0.08,blue:0.16,alpha:1),ending:NSColor(calibratedRed:0.075,green:0.19,blue:0.26,alpha:1))!.draw(in:bounds,angle:17)
   func txt(_ str:String,_ x:Double,_ y:Double,_ n:Double,_ col:NSColor,_ mono:Bool=false){
    (str as NSString).draw(at:NSPoint(x:x,y:y),withAttributes:[.font: mono ? NSFont.monospacedDigitSystemFont(ofSize:n,weight:.medium):NSFont.systemFont(ofSize:n,weight:.semibold),.foregroundColor:col])
   }
   txt("SCREEN STUDIO    /    AV TEST",56,52,18,c)
   txt("音视频同步测试",53,107,54,.white)
   txt("麦克风    ·    摄像头    ·    系统声音",57,200,23,.lightGray)
   txt(String(format:"%02d:%02d.%02d",Int(t)/60,Int(t)%60,Int(t*100)%100),54,296,68,.white,true)
   for i in 0..<42 {
     let v=Double(i),h=12+sin(t*4-v*0.24)*9+cos(v*0.3+t*2)*4+5
     c.withAlphaComponent(0.5+0.45*sin(v*0.13-t*1.8)).setFill()
     NSBezierPath(roundedRect:NSRect(x:58+v*11,y:441-h,width:6,height:h*2),xRadius:3,yRadius:3).fill()
   }
   for i in 0..<3 {
    let r=74.0+Double(i)*28.0
    let p=NSBezierPath(ovalIn:NSRect(x:720-r,y:245-r,width:2*r,height:2*r))
    c.withAlphaComponent(0.2).setStroke(); p.lineWidth=2;p.stroke()
    let a=t*(0.94+Double(i)*0.55)+Double(i)*1.5
    c.setFill();NSBezierPath(ovalIn:NSRect(x:720+r*cos(a)-9,y:245+r*sin(a)-9,width:18,height:18)).fill()
   }
 }
}
let a=NSApplication.shared
a.setActivationPolicy(.accessory)
let win=NSWindow(contentRect:NSRect(x:560,y:510,width:960,height:540),styleMask:[.titled,.closable,.miniaturizable],backing:.buffered,defer:false)
win.title="SS-CHECK-8842";win.titlebarAppearsTransparent=true;win.appearance=NSAppearance(named:.darkAqua)
let b=Board(frame:NSRect(x:0,y:0,width:960,height:540))
win.contentView=b;win.isReleasedWhenClosed=false;win.orderFrontRegardless()
Timer.scheduledTimer(withTimeInterval:1/30,repeats:true){_ in if !win.isVisible || FileManager.default.fileExists(atPath:"done"){a.terminate(nil)}; b.needsDisplay=true}
a.run()

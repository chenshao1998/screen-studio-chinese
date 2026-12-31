// Read only the labels needed for regression. Never print project or device names.
import AppKit
import ApplicationServices
let apps = NSRunningApplication.runningApplications(withBundleIdentifier:"com.timpler.screenstudio")
let supported = ["/Applications/Screen Studio.app",NSHomeDirectory()+"/Applications/Screen Studio.app"]
guard apps.count==1,let bundle=apps[0].bundleURL, supported.contains(bundle.path),AXIsProcessTrusted() else {
 print("暂时无法只读检查菜单，请改用人工验收。");exit(2)
}
let ax=AXUIElementCreateApplication(apps[0].processIdentifier)
func get(_ a:AXUIElement,_ s:String)->AnyObject? {
 var v:CFTypeRef?
 AXUIElementCopyAttributeValue(a,s as CFString,&v)
 return v
}
guard let bar=get(ax,"AXMenuBar") else {exit(2)}
var labels = Set<String>()
func visit(_ el:AXUIElement,_ level:Int){
 if level>3 { return }
 if let title=get(el,"AXTitle") as? String {
  if title=="Apple" {return}
  labels.insert(title)
 }
 if level<3 {for item in get(el,"AXChildren") as? [AXUIElement] ?? [] {visit(item,level+1)}}
}
visit(bar as! AXUIElement,0)
let mode=CommandLine.arguments.dropFirst().first ?? "idle"
guard ["idle","recording","editor"].contains(mode) else{exit(2)}
let expected=["文件","编辑","显示","录制","录制屏幕","录制窗口","录制区域","录制后","显示录制控制条","窗口","关闭窗口","重置窗口位置"] + (mode=="recording" ? ["结束录制"] : ["新建录制…"]) + (mode=="editor" ? ["导出…","快速导出为文件…","提取原始录制文件…"] : [])
let missing=expected.filter{!labels.contains($0)}
let english=["Record","New recording…","Record display","Record window","Record area","After Recording","Stop recording","Show recording widget","Window","Close Window","Reset windows positions"].filter{labels.contains($0)}
print("实测菜单",mode,"已匹配",expected.count-missing.count,"未见",missing,"残留英文",english)
if !missing.isEmpty || !english.isEmpty {exit(1)}

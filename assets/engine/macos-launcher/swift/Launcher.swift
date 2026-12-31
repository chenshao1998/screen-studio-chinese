import AppKit
import AVFoundation
import ApplicationServices
import CoreGraphics
import Darwin
import Foundation

private let appBundleId = "com.timpler.screenstudio"
private let vendorRequirement = #"identifier "com.timpler.screenstudio" and anchor apple generic and certificate leaf[subject.OU] = "SXF593CX2N""#
func runCommand(_ executable: String, _ arguments: [String], env: [String: String]? = nil, timeout: TimeInterval = 5.0) -> (Int32, String)? {
    let p = Process()
    p.executableURL = URL(fileURLWithPath: executable)
    p.arguments = arguments
    if let env = env { p.environment = env }
    p.standardInput = FileHandle.nullDevice
    p.standardError = FileHandle.nullDevice
    let outPipe = Pipe()
    p.standardOutput = outPipe

    let done = DispatchSemaphore(value: 0)
    p.terminationHandler = { _ in done.signal() }
    do { try p.run() } catch {
        p.terminationHandler = nil
        return nil
    }
    if done.wait(timeout: .now() + timeout) == .timedOut {
        p.terminate()
        _ = done.wait(timeout: .now() + 1.0)
        return nil
    }
    return (p.terminationStatus, String(decoding: outPipe.fileHandleForReading.readDataToEndOfFile(), as: UTF8.self))
}

func resolveScreenStudioApp() -> String {
    let userApp = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Applications/Screen Studio.app").path
    return FileManager.default.fileExists(atPath: userApp) ? userApp : "/Applications/Screen Studio.app"
}

func resolveNode() -> String? {
    let fm = FileManager.default
    let home = fm.homeDirectoryForCurrentUser.path
    let env = ProcessInfo.processInfo.environment
    var seen = Set<String>()

    func accept(_ raw: String?) -> String? {
        guard let trimmed = raw?.trimmingCharacters(in: .whitespacesAndNewlines), !trimmed.isEmpty else { return nil }
        let path = URL(fileURLWithPath: trimmed).standardizedFileURL.path
        guard seen.insert(path).inserted, fm.isExecutableFile(atPath: path) else { return nil }
        let check = "const [M,m]=process.versions.node.split('.').map(Number);process.exit(M>=22&&typeof WebSocket==='function'?0:1)"
        return runCommand(path, ["-e", check], env: ["HOME":home,"PATH":"/usr/bin:/bin"], timeout: 5.0)?.0 == 0 ? path : nil
    }



    for candidate in [
        "\(home)/.local/bin/node", "/opt/homebrew/bin/node", "/usr/local/bin/node", "/opt/local/bin/node", "/run/current-system/sw/bin/node",
        "\(home)/.volta/bin/node", "\(home)/.asdf/shims/node", "\(home)/.local/share/mise/shims/node",
        "\(home)/.local/share/fnm/aliases/default/bin/node", "\(home)/.fnm/aliases/default/bin/node",
        "\(home)/Library/Application Support/fnm/aliases/default/bin/node",
    ] {
        if let hit = accept(candidate) { return hit }
    }

    let nvmDir = (env["NVM_DIR"]?.isEmpty == false) ? env["NVM_DIR"]! : "\(home)/.nvm"
    for dir in ["\(nvmDir)/versions/node", "\(home)/node"] {
        let entries = ((try? fm.contentsOfDirectory(atPath: dir)) ?? []).sorted { $0.compare($1, options: .numeric) == .orderedDescending }
        for entry in entries {
            if let hit = accept("\(dir)/\(entry)/bin/node") { return hit }
        }
    }

    for dir in (env["PATH"] ?? "").split(separator: ":") {
        if let hit = accept("\(dir)/node") { return hit }
    }

    return nil
}

// AppKit can retain stale NSRunningApplication entries briefly after exit; confirm via read-only getpgid(2).
func pidGone(_ pid: pid_t) -> Bool {
    guard pid > 0 else { return true }
    errno = 0
    return getpgid(pid) == -1 && errno == ESRCH
}

func isAlive(_ app: NSRunningApplication) -> Bool {
    !app.isTerminated && !pidGone(app.processIdentifier)
}

final class Launcher: NSObject, NSApplicationDelegate {
    private let applicationPath = resolveScreenStudioApp()
    private lazy var appURL = URL(fileURLWithPath: applicationPath)
    private let helper = Process()
    private let statusPipe = Pipe()
    private var childPID: Int32 = 0
    private var handling = false, alertOpen = false, waitingShown = false, shownError = false, ready = false
    private var buffer = ""

    private var aliveApps: [NSRunningApplication] {
        NSRunningApplication.runningApplications(withBundleIdentifier: appBundleId).filter { isAlive($0) }
    }

    private func focusApp(_ app: NSRunningApplication) {
        if app.isHidden { app.unhide() }
        app.activate(options: [.activateAllWindows])
        if app.bundleURL?.path == applicationPath && isAlive(app) { NSWorkspace.shared.open(appURL) }
    }

    @discardableResult
    private func prompt(_ title: String, _ detail: String, _ buttons: [String] = ["好"]) -> Bool {
        alertOpen = true
        defer { alertOpen = false }
        NSApp.activate(ignoringOtherApps: true)
        let alert = NSAlert()
        alert.messageText = title
        alert.informativeText = detail
        buttons.forEach { alert.addButton(withTitle: $0) }
        if buttons.count > 1 { alert.buttons.last?.keyEquivalent = "\u{1b}" }
        return alert.runModal() == .alertFirstButtonReturn
    }

    private func end(_ title: String? = nil, _ detail: String = "") {
        if let title = title, !shownError {
            shownError = true
            _ = prompt(title, detail)
        }
        NSApp.terminate(nil)
    }

    private let purposeKeys = ["NSMicrophoneUsageDescription","NSCameraUsageDescription","NSAudioCaptureUsageDescription","NSBluetoothAlwaysUsageDescription","NSBluetoothPeripheralUsageDescription"]
    private func mediaStatus(_ type:AVMediaType) -> String {
        switch AVCaptureDevice.authorizationStatus(for:type) {
        case .authorized: return "allowed"
        case .denied: return "denied"
        case .notDetermined: return "pending"
        case .restricted: return "restricted"
        @unknown default: return "unknown"
        }
    }
    // Only on explicit first-time setup. Never start capture or retry a denial.
    private func setupMedia(_ types:[AVMediaType], node:String) {
        guard let type=types.first else { prepare(node); return }
        let rest=Array(types.dropFirst())
        guard AVCaptureDevice.authorizationStatus(for:type) == .notDetermined else {
            setupMedia(rest,node:node);return
        }
        AVCaptureDevice.requestAccess(for:type) { _ in
            DispatchQueue.main.async { self.setupMedia(rest,node:node) }
        }
    }

    // Sample only the launcher's own effective permissions. Never request authorization here.
    private func recordStartupStatus() {
        let folder = FileManager.default.homeDirectoryForCurrentUser.appendingPathComponent("Library/Application Support/Chenshao Screen Studio")
        let info: [String:Any] = ["pid":ProcessInfo.processInfo.processIdentifier,
            "camera":mediaStatus(.video), "microphone":mediaStatus(.audio),
            "screen":CGPreflightScreenCaptureAccess(), "accessibility":AXIsProcessTrusted(),
            "at":Int(Date().timeIntervalSince1970)]
        guard let data = try? JSONSerialization.data(withJSONObject:info) else { return }
        try? data.write(to:folder.appendingPathComponent("startup.json"),options:.atomic)
    }
    func applicationDidFinishLaunching(_ notification: Notification) {
        guard purposeKeys.allSatisfy({ !(Bundle.main.object(forInfoDictionaryKey:$0) as? String ?? "").trimmingCharacters(in:.whitespacesAndNewlines).isEmpty }) else {
            end("启动器用途说明不完整","为避免请求设备时异常退出，已停止启动。请先检查启动器版本及签名。");return
        }
        begin()
    }

    func applicationWillTerminate(_ notification: Notification) {
        statusPipe.fileHandleForReading.readabilityHandler = nil
        if helper.isRunning { helper.terminate() } // Triggers helper.js SIGTERM handler to detach cleanly.
    }

    func applicationShouldHandleReopen(_ sender: NSApplication, hasVisibleWindows flag: Bool) -> Bool {
        if alertOpen {
            NSApp.activate(ignoringOtherApps: true)
        } else if NSEvent.modifierFlags.contains(.option), let node = currentNode {
            _ = showProxySettings(node, running: true)
        } else if childPID > 0, let active = aliveApps.first(where: { $0.processIdentifier == childPID }) {
            focusApp(active)
        }
        return false
    }

    private let wantsSettings = NSEvent.modifierFlags.contains(.option) || CommandLine.arguments.contains("--proxy-settings")
    private var currentNode: String?

    private func showProxySettings(_ node: String, running: Bool) -> Bool {
        guard let script = Bundle.main.resourceURL?.appendingPathComponent("src/proxy.js").path else { return false }
        let safeEnv = ["HOME": FileManager.default.homeDirectoryForCurrentUser.path, "PATH": "/usr/bin:/bin"]
        let modes = ["clash","system","direct"]
        let read = runCommand(node, [script, "get"], env: safeEnv)
        let parts = (read?.1 ?? "").split(whereSeparator: { $0.isWhitespace }).map(String.init)
        let menu = NSPopUpButton(frame:NSRect(x:0,y:48,width:316,height:28))
        menu.addItems(withTitles:["Clash 本机代理","跟随系统设置","直连（关闭应用代理）"])
        menu.selectItem(at:modes.firstIndex(of:parts.first ?? "") ?? 1)
        let field = NSTextField(string:parts.count == 2 ? parts[1] : "7897")
        field.frame = NSRect(x:177,y:8,width:132,height:25)
        let label = NSTextField(labelWithString:"Clash HTTP / 混合端口")
        label.frame = NSRect(x:4,y:10,width:170,height:20)
        let view = NSView(frame:NSRect(x:0,y:0,width:320,height:86))
        for item in [menu as NSView,field,label] { view.addSubview(item) }
        alertOpen = true
        defer { alertOpen = false }
        NSApp.activate(ignoringOtherApps:true)
        let alert = NSAlert()
        alert.messageText = "Screen Studio 中文版 · 网络设置"
        alert.informativeText = "仅影响从此入口启动的 Screen Studio。Clash 地址固定为 127.0.0.1。"+(running ? "保存后，下次完整退出并重开时生效。" : "保存后将按所选模式启动。")
        alert.accessoryView = view
        alert.addButton(withTitle:running ? "保存" : "保存并启动")
        alert.addButton(withTitle:"取消").keyEquivalent = "\u{1b}"
        while alert.runModal() == .alertFirstButtonReturn {
            let port = field.stringValue.trimmingCharacters(in:.whitespacesAndNewlines)
            if let n = Int(port), (1...65535).contains(n) {
                if runCommand(node,[script,modes[menu.indexOfSelectedItem],String(n)],env:safeEnv)?.0 == 0 { return true }
                alert.informativeText = "无法保存。请检查个人应用支持目录里的代理配置及写入权限。"
            } else { alert.informativeText = "请输入 1 到 65535 之间的端口号。" }
        }
        return false
    }

    private func begin() {
        if handling { return }
        handling = true

        if let ownId = Bundle.main.bundleIdentifier {
            let myPid = ProcessInfo.processInfo.processIdentifier
            if let existing = NSRunningApplication.runningApplications(withBundleIdentifier: ownId)
                .first(where: { $0.processIdentifier != myPid && isAlive($0) }) {
                if let active = aliveApps.first(where: { $0.bundleURL?.path == applicationPath }) ?? aliveApps.first {
                    focusApp(active)
                } else {
                    existing.activate(options: [.activateAllWindows])
                }
                end()
                return
            }
        }

        guard !(applicationPath != "/Applications/Screen Studio.app" && FileManager.default.fileExists(atPath: "/Applications/Screen Studio.app")) else { end("存在两个 Screen Studio", "请先确认唯一的安装位置。");return }
        guard FileManager.default.fileExists(atPath: applicationPath) else {
            end("找不到 Screen Studio", "未在 \(applicationPath) 找到官方版。请先安装。")
            return
        }

        DispatchQueue.global(qos: .userInitiated).async {
            let codesignOk = runCommand("/usr/bin/codesign", ["--verify", "--deep", "--strict", "-R=" + vendorRequirement, self.applicationPath], timeout: 30.0)?.0 == 0
            let spctlOk = runCommand("/usr/sbin/spctl", ["--assess", "--type", "execute", self.applicationPath], timeout: 30.0)?.0 == 0
            let runtime = resolveNode()
            DispatchQueue.main.async {
                guard codesignOk && spctlOk else {
                    self.end("无法验证官方签名", "请确认原版 Screen Studio 未被修改且已完成更新，或从官网重新安装后再试。")
                    return
                }
                guard let node = runtime else {
                    self.end("未找到 Node.js (≥ 22.0.0)", "启动器需要本机已安装 Node.js 22.0.0 或更高版本（支持 Homebrew、官方安装包、nvm、fnm、mise、Volta 或 PATH）。你仍可直接打开原版 Screen Studio。")
                    return
                }
                self.currentNode = node
                if self.wantsSettings && !self.showProxySettings(node, running:false) { self.end(); return }
                if CommandLine.arguments.contains("--setup-media") && self.aliveApps.isEmpty {
                    self.setupMedia([.audio,.video],node:node)
                } else { self.prepare(node) }
            }
        }
    }

    private func prepare(_ node: String) {
        let apps = aliveApps
        guard let runningApp = apps.first else { start(node); return }
        guard apps.count == 1 && runningApp.bundleURL?.path == applicationPath else {
            end("另一个 Screen Studio 正在运行", "检测到其他路径或多个 Screen Studio 实例正在运行。请先保存工作并正常退出它们，再打开中文启动器。")
            return
        }
        guard prompt(
            "切换到中文界面？",
            "Screen Studio 当前正在运行，需要退出后以中文模式重新打开。请先保存项目，确认录制、导出和更新均已结束。",
            ["退出并重新打开", "取消"]
        ) else { end(); return }

        if isAlive(runningApp) && !runningApp.terminate() && isAlive(runningApp) {
            end("请先退出 Screen Studio", "无法自动请求原版退出（可能有未保存提示或正在更新）。请在原版按 ⌘Q 正常退出，再双击中文启动器。")
            return
        }
        waitForExit(runningApp, node, 100)
    }

    private func waitForExit(_ target: NSRunningApplication, _ node: String, _ tries: Int) {
        if !isAlive(target) || aliveApps.allSatisfy({ $0.processIdentifier != target.processIdentifier }) {
            DispatchQueue.main.asyncAfter(deadline: .now() + 1.0) { self.start(node) }
            return
        }
        if tries <= 0 {
            end("Screen Studio 仍在运行", "请处理原版窗口的保存确认或更新流程并正常退出，再打开中文启动器。")
            return
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) { self.waitForExit(target, node, tries - 1) }
    }

    private func start(_ node: String) {
        guard aliveApps.isEmpty else { end("Screen Studio 仍在运行", "请先正常退出所有 Screen Studio 窗口，再打开中文启动器。"); return }
        guard let scriptURL = Bundle.main.url(forResource: "helper", withExtension: "js") else {
            end("启动器文件不完整", "缺少内置翻译辅助脚本 helper.js，请重新构建启动器。")
            return
        }

        helper.executableURL = URL(fileURLWithPath: node)
        helper.arguments = [scriptURL.path, applicationPath]
        var env = ProcessInfo.processInfo.environment
        for k in env.keys where k.hasPrefix("NODE_") || k.hasPrefix("DYLD_") || k.hasPrefix("ELECTRON_") { env.removeValue(forKey: k) }
        helper.environment = env
        helper.currentDirectoryURL = URL(fileURLWithPath: "/")
        helper.standardInput = FileHandle.nullDevice
        helper.standardError = FileHandle.nullDevice
        helper.standardOutput = statusPipe

        statusPipe.fileHandleForReading.readabilityHandler = { handle in
            let data = handle.availableData
            if data.isEmpty { handle.readabilityHandler = nil; return }
            let chunk = String(decoding: data, as: UTF8.self)
            DispatchQueue.main.async { self.receive(chunk) }
        }
        helper.terminationHandler = { process in
            DispatchQueue.main.asyncAfter(deadline: .now() + 0.3) {
                if self.shownError { return }
                if !self.ready && (process.terminationStatus != 0 || self.childPID == 0) {
                    self.end("启动器未能完成中文加载", "原版 Screen Studio 文件和自动更新设置未更改；若原版窗口已打开，将继续以英文运行。")
                } else if !self.alertOpen {
                    self.end()
                }
            }
        }
        recordStartupStatus()
        do { try helper.run() } catch { end("无法启动翻译组件", "请直接打开原版 Screen Studio。") }
    }

    private func receive(_ chunk: String) {
        buffer += chunk
        while let idx = buffer.firstIndex(of: "\n") {
            let line = String(buffer[..<idx]).trimmingCharacters(in: .whitespacesAndNewlines)
            buffer.removeSubrange(...idx)
            if line.hasPrefix("pid ") { childPID = Int32(line.dropFirst(4)) ?? 0; continue }
            if line.hasPrefix("failed proxy ") {
                let reason = line == "failed proxy config" ? "代理配置格式异常。" : "无法连接本机 Clash 端口 "+String(line.dropFirst(13))+"。请先打开 Clash 并检查端口。"
                end("Screen Studio 未启动",reason+"按住 Option 双击中文版，可更改端口、跟随系统或直连。")
                return
            }
            switch line {
            case "ready":
                ready = true
                
            case "waiting":
                if !ready && !waitingShown && helper.isRunning {
                    waitingShown = true
                    _ = prompt("中文界面仍在等待加载", "官方 Screen Studio 可能仍在以英文运行（未强制结束进程）。若窗口始终是英文，请在任务完成后正常退出并重新打开中文启动器。")
                    if !helper.isRunning && !ready && !shownError { end() }
                }
            case "disconnected":
                end(
                    ready ? "中文翻译连接已断开" : "无法连接中文翻译组件",
                    "官方 Screen Studio 可能仍在以英文运行（未强制结束进程）。如需恢复中文，请先保存工作并正常退出应用，再重新打开中文启动器。"
                )
            case "failed native":
                end("原生菜单初始化失败", "本次启动已停止。请从原版打开，或恢复备份。无需重置录屏权限。")
            case "failed verify":
                end("无法验证官方签名", "请确认官方原版已完成更新，或从官网重新安装后再试。")
            case "failed spawn", "failed":
                end("无法打开 Screen Studio", "请直接启动原版 Screen Studio 检查运行状态。")
            default:
                break
            }
            if shownError { return }
        }
    }
}

let app = NSApplication.shared
let delegate = Launcher()
app.delegate = delegate
app.run()

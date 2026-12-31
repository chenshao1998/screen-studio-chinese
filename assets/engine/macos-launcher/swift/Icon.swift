import AppKit
import Foundation

guard CommandLine.arguments.count >= 2 else {
    fputs("Usage: Icon <output.iconset>\n", stderr)
    exit(1)
}

let outputDir = URL(fileURLWithPath: CommandLine.arguments[1], isDirectory: true)
try FileManager.default.createDirectory(at: outputDir, withIntermediateDirectories: true)

for size in [16, 32, 128, 256, 512] {
    for factor in [1, 2] {
        let pixels = size * factor
        guard let bitmap = NSBitmapImageRep(
            bitmapDataPlanes: nil, pixelsWide: pixels, pixelsHigh: pixels,
            bitsPerSample: 8, samplesPerPixel: 4, hasAlpha: true, isPlanar: false,
            colorSpaceName: .deviceRGB, bytesPerRow: 0, bitsPerPixel: 0
        ), let gc = NSGraphicsContext(bitmapImageRep: bitmap) else {
            fputs("Failed to allocate bitmap context\n", stderr)
            exit(1)
        }

        NSGraphicsContext.saveGraphicsState()
        NSGraphicsContext.current = gc
        let ctx = gc.cgContext
        let scale = CGFloat(pixels) / 1024.0
        ctx.scaleBy(x: scale, y: scale)

        let frame = NSRect(x: 100, y: 100, width: 824, height: 824)
        let background = NSBezierPath(roundedRect: frame, xRadius: 192, yRadius: 192)
        ctx.saveGState()
        ctx.setShadow(offset: CGSize(width: 0, height: -14), blur: 24, color: NSColor.black.withAlphaComponent(0.24).cgColor)
        NSColor.white.setFill()
        background.fill()
        ctx.restoreGState()

        background.addClip()
        NSGradient(colors: [
            NSColor(srgbRed: 0.66, green: 0.31, blue: 0.96, alpha: 1),
            NSColor(srgbRed: 0.26, green: 0.11, blue: 0.56, alpha: 1),
            NSColor(srgbRed: 0.13, green: 0.05, blue: 0.21, alpha: 1),
        ])!.draw(in: frame, angle: -55)

        let screen = NSBezierPath(roundedRect: NSRect(x:225,y:342,width:574,height:396),xRadius:58,yRadius:58)
        screen.lineWidth = 45
        NSColor.white.setStroke()
        screen.stroke()
        NSColor.systemPink.setFill()
        NSBezierPath(ovalIn:NSRect(x:312,y:484,width:124,height:124)).fill()
        let badge = NSRect(x: 502, y: 129, width: 388, height: 388)
        NSColor.white.setFill()
        NSBezierPath(roundedRect: badge, xRadius: 110, yRadius: 110).fill()

        let attrs: [NSAttributedString.Key: Any] = [
            .font: NSFont(name: "PingFangSC-Semibold", size: 285) ?? NSFont.boldSystemFont(ofSize: 285),
            .foregroundColor: NSColor(srgbRed: 0.18, green: 0.23, blue: 0.72, alpha: 1),
        ]
        let label = "中" as NSString
        let bounds = label.size(withAttributes: attrs)
        label.draw(at: NSPoint(x: badge.midX - bounds.width / 2, y: badge.midY - bounds.height / 2 + 6), withAttributes: attrs)

        gc.flushGraphics()
        NSGraphicsContext.restoreGraphicsState()

        guard let pngData = bitmap.representation(using: .png, properties: [:]) else {
            fputs("Failed to encode PNG icon\n", stderr)
            exit(1)
        }
        let fileName = "icon_\(size)x\(size)" + (factor == 1 ? "" : "@2x") + ".png"
        try pngData.write(to: outputDir.appendingPathComponent(fileName))
    }
}

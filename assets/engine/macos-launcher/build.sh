#!/usr/bin/env bash
set -euo pipefail

CALLER_PWD="$(pwd)"
SCRIPT_DIR="$(cd -- "$(dirname -- "${BASH_SOURCE[0]}")" && pwd)"
REPO_ROOT="$(cd -- "$SCRIPT_DIR/.." && pwd)"
APP_NAME="Screen Studio 中文版.app"
BUNDLE_ID="local.chenshao.screenstudio.zh-launcher"

[[ $# == 1 && -d "$1" && ! -e "$1/$APP_NAME" ]] || { echo "需要空的构建目录"; exit 1; }
OUTPUT_DIR="$1"
[[ "$(uname -s)" == "Darwin" ]] || { echo "Error: build.sh requires macOS." >&2; exit 1; }
export PATH="$PATH:/opt/homebrew/bin:/usr/local/bin"
for tool in swiftc iconutil codesign plutil node; do
  command -v "$tool" >/dev/null 2>&1 || { echo "Error: '$tool' not found." >&2; exit 1; }
done
node -e 'const [M, m] = process.versions.node.split(".").map(Number); process.exit((M >= 22 && typeof WebSocket === "function") ? 0 : 1)' || {
  echo "Error: Node.js >= 22.0.0 is required." >&2; exit 1;
}

TMP_BASE="${TMPDIR:-/tmp}"
WORK_TMP="$(mktemp -d "${TMP_BASE%/}/screenstudio-zh-launcher.XXXXXXXX")"
trap 'rm -rf "$WORK_TMP"' EXIT
mkdir -p "$WORK_TMP/swift-cache" "$WORK_TMP/Chinese.iconset"

swiftc -module-cache-path "$WORK_TMP/swift-cache" "$SCRIPT_DIR/swift/Icon.swift" -o "$WORK_TMP/IconGen"
"$WORK_TMP/IconGen" "$WORK_TMP/Chinese.iconset"
iconutil -c icns "$WORK_TMP/Chinese.iconset" -o "$WORK_TMP/Chinese.icns"
swiftc -module-cache-path "$WORK_TMP/swift-cache" -O "$SCRIPT_DIR/swift/Launcher.swift" -o "$WORK_TMP/ZhLauncher"

APP_BUNDLE="$OUTPUT_DIR/$APP_NAME"
CONTENTS_DIR="$APP_BUNDLE/Contents"
RESOURCES_DIR="$CONTENTS_DIR/Resources"

mkdir -p "$CONTENTS_DIR/MacOS" "$RESOURCES_DIR/src"

cp "$WORK_TMP/ZhLauncher" "$CONTENTS_DIR/MacOS/ZhLauncher"
chmod 755 "$CONTENTS_DIR/MacOS/ZhLauncher"
cp "$WORK_TMP/Chinese.icns" "$RESOURCES_DIR/Chinese.icns"
cp "$REPO_ROOT/LICENSE" "$RESOURCES_DIR/LICENSE"
cp "$REPO_ROOT"/src/{dictionary,templates,pack-version}.json "$RESOURCES_DIR/src/"
cp "$SCRIPT_DIR/helper.js" "$RESOURCES_DIR/helper.js"
for js_file in macos-launch.js translate.js recording-menu.js native-ui.js bootstrap.js pack.js proxy.js; do
  cp "$REPO_ROOT/src/$js_file" "$RESOURCES_DIR/src/$js_file"
done

node - "$REPO_ROOT/package.json" "$CONTENTS_DIR/Info.plist" "$BUNDLE_ID" <<'NODE'
'use strict';
const fs = require('fs');
const [pkgPath, plistPath, bundleId] = process.argv.slice(2);
const ver = String(JSON.parse(fs.readFileSync(pkgPath, 'utf8')).version || '1.0.0').trim();
const buildVer = ver.replace(/[^0-9.]/g, '').split('.').filter(Boolean).join('.') || '1';
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
fs.writeFileSync(plistPath, `<?xml version="1.0" encoding="UTF-8"?>
<!DOCTYPE plist PUBLIC "-//Apple//DTD PLIST 1.0//EN" "http://www.apple.com/DTDs/PropertyList-1.0.dtd">
<plist version="1.0"><dict>
\t<key>CFBundleDevelopmentRegion</key><string>zh-Hans</string>
\t<key>CFBundleDisplayName</key><string>Screen Studio 中文版</string>
\t<key>CFBundleExecutable</key><string>ZhLauncher</string>
\t<key>CFBundleIconFile</key><string>Chinese.icns</string>
\t<key>CFBundleIdentifier</key><string>${esc(bundleId)}</string>
\t<key>CFBundleInfoDictionaryVersion</key><string>6.0</string>
\t<key>CFBundleName</key><string>Screen Studio 中文版</string>
\t<key>CFBundlePackageType</key><string>APPL</string>
\t<key>CFBundleShortVersionString</key><string>${esc(ver)}</string>
\t<key>CFBundleVersion</key><string>${esc(buildVer)}</string>
\t<key>LSMinimumSystemVersion</key><string>13.0</string>
\t<key>LSUIElement</key><true/>
\t<key>NSHighResolutionCapable</key><true/>
\t<key>NSMicrophoneUsageDescription</key><string>选择麦克风录制时，Screen Studio 需要采集你的声音，用于视频旁白。</string>
\t<key>NSCameraUsageDescription</key><string>选择摄像头录制时，Screen Studio 需要获取画面，用于摄像头预览和视频录制。</string>
\t<key>NSAudioCaptureUsageDescription</key><string>开启系统声音时，Screen Studio 需要采集所选应用或系统播放的声音。</string>
\t<key>NSBluetoothAlwaysUsageDescription</key><string>使用蓝牙音频设备时，Screen Studio 需要识别可用的录音设备。</string>
\t<key>NSBluetoothPeripheralUsageDescription</key><string>使用蓝牙外设时，Screen Studio 需要识别可用的录音设备。</string>
</dict></plist>\n`, 'utf8');
NODE

plutil -lint "$CONTENTS_DIR/Info.plist" >/dev/null
for key in NSMicrophoneUsageDescription NSCameraUsageDescription NSAudioCaptureUsageDescription NSBluetoothAlwaysUsageDescription NSBluetoothPeripheralUsageDescription; do
  desc="$(/usr/bin/plutil -extract "$key" raw -expect string "$CONTENTS_DIR/Info.plist")"
  [[ -n "$desc" ]] || { echo "缺少隐私用途说明 $key" >&2; exit 1; }
done
node --check "$RESOURCES_DIR/helper.js"
node -e 'require(process.argv[1]).bundled()' "$RESOURCES_DIR/src/pack.js"
echo 1 > "$RESOURCES_DIR/translation-api"
for js_file in macos-launch.js translate.js recording-menu.js native-ui.js bootstrap.js pack.js proxy.js; do
  node --check "$RESOURCES_DIR/src/$js_file"
done

codesign --force --sign - --timestamp=none "$APP_BUNDLE"
codesign --verify --deep --strict "$APP_BUNDLE"
echo "Built: $APP_BUNDLE"


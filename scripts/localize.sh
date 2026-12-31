#!/bin/zsh
set -euo pipefail
umask 077
root="${0:A:h:h}"
cd "$root/assets/engine"
app="$HOME/Applications/Screen Studio 中文版.app"
bundle="local.chenshao.screenstudio.zh-launcher"
mode="${1:---check-only}"
die(){ echo "$1" >&2; exit 1; }
verify_launcher(){
  local target="$1"
  [[ ! -L "$target" && -d "$target" && "$(/usr/libexec/PlistBuddy -c 'Print :CFBundleIdentifier' "$target/Contents/Info.plist")" == "$bundle" ]] && /usr/bin/codesign --verify --deep --strict "$target"
}
fingerprint(){
  /usr/bin/codesign -dv --verbose=4 "$app" 2>&1 | /usr/bin/awk -F= '/^CDHash=/{print $2}'
}
idle(){
  if /bin/ps -axo comm= | /usr/bin/grep -Fx "$app/Contents/MacOS/ZhLauncher" >/dev/null; then die '请先正常退出中文版。';fi
}
backup(){
  verify_launcher "$app" || die '已有同名文件无法确认，保留原状。'
  local dir="$HOME/Library/Application Support/Chenshao Screen Studio/backups"
  mkdir -p "$dir"
  saved="$(mktemp -d "$dir/backup.XXXXXXXX")/launcher.backup"
  mv "$app" "$saved"
  echo "原启动器已移到 $saved"
}
compatible(){
  local r="$1/Contents/Resources"
  local key
  for key in NSMicrophoneUsageDescription NSCameraUsageDescription NSAudioCaptureUsageDescription NSBluetoothAlwaysUsageDescription NSBluetoothPeripheralUsageDescription;do
    [[ -n "$(/usr/bin/plutil -extract "$key" raw -expect string "$1/Contents/Info.plist" 2>/dev/null)" ]] || return 1
  done
  [[ -f "$r/translation-api" && "$(<"$r/translation-api")" == 1 ]] || return 1
  for f in src/translate.js src/recording-menu.js src/native-ui.js src/bootstrap.js src/macos-launch.js src/pack.js src/proxy.js; do
    cmp -s "$f" "$r/$f" || return 1
  done
  cmp -s macos-launcher/helper.js "$r/helper.js"
}
check_signature(){
  verify_launcher "$app" || die '启动器签名校验失败，未重建。'
  local after="$(fingerprint)"
  [[ -n "$before" && "$before" == "$after" ]] || die '启动器签名出现变化，暂停后续操作。'
  echo "更新前后启动器签名一致 $after"
}
if [[ "$mode" == --uninstall ]];then idle;backup;exit 0;fi
/usr/bin/shasum -a 256 -c SHA256SUMS >/dev/null || die '工程校验失败，已停止。'
official="$(node -e 'const m=require("./src/macos-launch.js");const app=m.resolveMacApp();m.verifyOfficialApp(app);console.log(app)')"
echo "$official"
/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$official/Contents/Info.plist"
/usr/bin/shasum -a 256 "$official/Contents/Resources/app.asar"
installed=no
if [[ -e "$app" || -L "$app" ]];then
  verify_launcher "$app" || die '同名启动器身份或签名不符，保留原状。'
  installed=yes
  before="$(fingerprint)"
  echo "启动器签名 $before"
  if [[ "$mode" == --install || "$mode" == --migrate ]];then
    if compatible "$app";then mode=--update
    elif [[ "$mode" != --migrate ]];then die '需要单独迁移，普通安装不会重签或覆盖现有入口。'
    fi
  fi
fi
# Missing launchers may have been moved. Never silently sign a replacement.
state="$HOME/Library/Application Support/Chenshao Screen Studio"
if [[ "$installed" == no ]];then
  [[ "$mode" != --migrate ]] || die '找不到要迁移的旧启动器。请先核对个人应用程序目录与备份。'
  if [[ "$mode" == --install && ( -f "$state/startup.json" || -d "$state/backups" ) ]];then
    die '发现旧入口记录，请先找回并核对原启动器，避免重复授权。确认无法恢复且本人接受重新授权后才可使用 --reinstall。'
  fi
fi
if [[ "$mode" == --reinstall ]];then
  [[ "$installed" == no ]] || die '已有入口，禁止重建。请使用 --check-only 或 --update。'
  mode=--install
fi
case "$mode" in
--check-only|--permissions)
  if [[ "$installed" == no ]];then echo '尚未安装中文启动器';exit 0;fi
  if [[ "$mode" == --permissions ]];then node "$root/scripts/permissions.cjs";fi
  compatible "$app" || die '旧版或不同的引擎，需要检查迁移条件。'
  node "$root/scripts/data.cjs" status
  node src/proxy.js status ;;
--proxy)
  [[ "$installed" == yes ]] && compatible "$app" || die '当前启动器不支持独立代理配置。'
  shift
  node src/proxy.js "$@"
  check_signature ;;
--update|--rollback)
  [[ "$installed" == yes ]] && compatible "$app" || die '没有兼容启动器，未修改任何安装文件。'
  node "$root/scripts/data.cjs" "${mode#--}"
  check_signature ;;
--install|--migrate)
  idle
  [[ -d /Applications/Screen\ Studio.app ]] || die '首次构建和迁移请使用 /Applications 下的官方版。请自行核对安装位置，不自动移动。'
  if [[ "$installed" == yes ]];then
    oldVersion="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")"
    case "$oldVersion" in
      1.0.0|1.1.0) [[ ! -e "$app/Contents/Resources/src/proxy.js" ]] || die '旧入口结构异常，未迁移。' ;;
      1.2.0|1.3.0|1.4.0) cmp -s src/proxy.js "$app/Contents/Resources/src/proxy.js" || die '已有代理模块不同，保留现有入口。' ;;
      *) die '仅支持从已核实的 1.0.0 到 1.4.0 的已知版本迁移。' ;;
    esac
    if [[ "$oldVersion" == 1.4.0 ]]; then
      for key in recording-menu.js macos-launch.js translate.js pack.js proxy.js; do
        cmp -s "src/$key" "$app/Contents/Resources/src/$key" || die '1.4.0 引擎不同，保留现有启动器。'
      done
      [[ "$(/usr/bin/shasum -a 256 "$app/Contents/Resources/helper.js" | /usr/bin/awk '{print $1}')" == 79d959ac5991d96499c36484a9ed314a9aa7718a8b443f742a4f578692dff8a3 ]] || die '旧启动模块不同，保留原状。'
    elif [[ "$oldVersion" == 1.3.0 ]]; then
      [[ "$(/usr/bin/shasum -a 256 "$app/Contents/Resources/src/recording-menu.js" | /usr/bin/awk '{print $1}')" == fb042a98f81bf7ca01d2b4e01642e5615d86cf7d54e753d5db26911f64f0bd36 ]] || die '1.3.0 菜单模块不同，保留原入口。'
    else
      [[ ! -e "$app/Contents/Resources/src/recording-menu.js" ]] || die '已存在其他菜单引擎，保留现有入口。'
    fi
  fi
  mkdir -p "$HOME/Applications"
  temp="$(mktemp -d "$HOME/Applications/.sszh-build.XXXXXXXX")"
  trap '[[ ! -d "$temp" ]] || /usr/bin/find "$temp" -depth -delete' EXIT
  /bin/bash macos-launcher/build.sh "$temp"
  staged="$temp/${app:t}"
  verify_launcher "$staged" && compatible "$staged" || die '新启动器验收失败，未替换旧版。'
  node "$root/scripts/test-privacy.cjs" "$staged"
  node "$root/scripts/test-menu.cjs"
  node "$root/scripts/test-native.cjs"
  node "$root/scripts/test-consent.cjs"
  node "$root/scripts/test-update.cjs" "$staged"
  node "$root/scripts/test-proxy.cjs" "$staged"
  idle
  node "$root/scripts/data.cjs" update
  saved=""
  if [[ "$installed" == yes ]];then
    [[ "$(fingerprint)" == "$before" ]] || die '原应用已变化，停止迁移。'
    backup
  fi
  if [[ -e "$app" || -L "$app" ]];then die '目标被占用，停止安装。';fi
  if ! mv "$staged" "$app" || ! verify_launcher "$app";then
    if [[ -d "$app" && ! -e "$staged" ]];then mv "$app" "$staged";fi
    if [[ -n "$saved" && ! -e "$app" ]];then mv "$saved" "$app";fi
    die '安装未通过，已尝试恢复原入口。'
  fi
  echo "启动器已安装 $(fingerprint)。日常使用 --update 更新中文数据。" ;;
--launch|--setup-media)
  [[ "$installed" == yes ]] && compatible "$app" || die '启动器缺失或不兼容。'
  if [[ "$mode" == --setup-media ]];then
    idle
    /usr/bin/open "$app" --args --setup-media
  else
    /usr/bin/open "$app"
  fi ;;
*) die '可用参数 --check-only / --permissions / --install / --proxy / --update / --rollback / --migrate / --launch / --setup-media / --uninstall';;
esac

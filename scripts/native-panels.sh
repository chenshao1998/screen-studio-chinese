#!/bin/zsh
# Optional macOS save panels. Never invoked during dictionary updates.
set -eu
setopt pipefail
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
die(){ print -u2 -- "$1"; exit 1; }
mode=${1:---status}
[[ $# -le 1 ]] || die '仅支持 --status、--enable 或 --remove。'
app="/Applications/Screen Studio.app"
if [[ -d "$HOME/Applications/Screen Studio.app" ]];then
  [[ ! -e "$app" ]] || die '发现多个原版，保留原状。'
  app="$HOME/Applications/Screen Studio.app"
fi
res="$app/Contents/Resources"
for d in "$app" "$app/Contents" "$res";do [[ -d "$d" && ! -L "$d" ]] || die '路径不存在或是符号链接。';done
lang="$res/zh-Hans.lproj"
verify(){
  codesign --verify --deep --strict -R='identifier "com.timpler.screenstudio" and anchor apple generic and certificate leaf[subject.OU] = "SXF593CX2N"' "$app" &&
  spctl --assess --type execute "$app"
}
hash_app(){ codesign -dv --verbose=4 "$app" 2>&1 | awk -F= '/^CDHash=/{print $2}'; }
verify || die '官方应用校验未通过。'
before="$(hash_app)"
version="$(/usr/libexec/PlistBuddy -c 'Print :CFBundleShortVersionString' "$app/Contents/Info.plist")"
print -- "Screen Studio $version 签名 $before"
[[ -n "$before" && ! -L "$lang" ]] || die '签名或语言目录异常。'
if [[ "$mode" == --status ]];then
  if [[ -d "$lang" ]];then print '已存在简体中文资源目录。';else print '未发现 zh-Hans.lproj。';fi
  exit 0
fi
[[ "$version" == 4.2.1-5132 && "$before" == da4aaa308d1e6b57147c5057694d75cb40fcf2c5 ]] || die '版本已变化，需先在临时副本上重新验证。'
case "$mode" in
--enable)
  if [[ -d "$lang" ]];then print '已有简体中文资源目录，未改动。';exit 0;fi
  [[ ! -e "$lang" && -d "$res/en.lproj" ]] || die '资源结构不同，保留原状。'
  mkdir -m 755 "$lang"
  if ! verify || [[ "$(hash_app)" != "$before" ]];then
    rmdir "$lang" || die '该目录已变化，请人工检查。'
    die '校验失败，已撤回空目录。'
  fi ;;
--remove)
  [[ -d "$lang" && ! -L "$lang" && "$before" == da4aaa308d1e6b57147c5057694d75cb40fcf2c5 ]] || die '当前版本或目录不符，未移除。'
  rmdir "$lang" || die '无法移除或目录非空，未删除文件。'
  if ! verify || [[ "$(hash_app)" != "$before" ]];then
    mkdir -m 755 "$lang"; die '校验失败，已恢复空目录。'
  fi ;;
*) die '仅支持 --status、--enable 或 --remove。';;
esac
print -- "系统面板语言目录已调整，签名保持 $before。下次完整重开生效。"

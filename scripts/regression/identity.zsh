#!/bin/zsh
# Only record app identities and purpose checks. No grants or TCC writes.
set -euo pipefail
umask 077
export PATH=/usr/bin:/bin:/usr/sbin:/sbin
app="$HOME/Applications/Screen Studio 中文版.app"
official="/Applications/Screen Studio.app"
if [[ -d "$HOME/Applications/Screen Studio.app" ]];then
 [[ ! -e "$official" ]] || exit 1
 official="$HOME/Applications/Screen Studio.app"
fi
identity(){
 local target="$1" rule="$2" hash
 [[ ! -L "$target" && -d "$target" ]]
 codesign --verify --strict --deep "-R=$rule" "$target"
 hash="$(codesign -dv --verbose=4 "$target" 2>&1|awk -F= '/^CDHash=/{print $2}')"
 [[ -n "$hash" ]] || return 1
 print -r -- "$hash"
}
[[ $# == 2 && ( "$1" == before || "$1" == after ) ]] || { echo '使用 before 或 after，后接临时基准文件路径';exit 1; }
current="$(identity "$app" 'identifier "local.chenshao.screenstudio.zh-launcher"')"
current+=" $(identity "$official" 'identifier "com.timpler.screenstudio" and anchor apple generic and certificate leaf[subject.OU] = "SXF593CX2N"')"
if [[ "$1" == before ]];then
 setopt noclobber
 print -r -- "$current" > "$2"
else
 [[ -f "$2" && ! -L "$2" && "$(<"$2")" == "$current" ]] || { echo '签名不一致，停止操作并核实备份。';exit 2; }
 echo '中文版和官方版的签名均未变。另核对四项权限和实录结果。'
fi

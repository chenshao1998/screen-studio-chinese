# Screen Studio 自动汉化 · macOS

**Skill v1.5.0**　·　中文启动器 1.5.0　·　中文数据 1.3.1

通过一个中文入口打开本机已安装的 Screen Studio。支持录制工具栏、麦克风、摄像头、系统声音、设置、编辑器、顶部菜单和常用保存与关闭弹窗。支持单独为 Screen Studio 选择跟随系统、直连或本机 Clash 代理。默认跟随系统。

这是独立社区工具。需要自行安装并按官方要求使用 Screen Studio。发布包不包含官方应用、账号、许可证、代理服务或个人录制素材。

[最新正式版与校验清单](https://github.com/chenshao1998/screen-studio-chinese/releases/latest) · [版本记录](https://github.com/chenshao1998/screen-studio-chinese/releases) · [操作与恢复](SKILL.md) · [实录验收](references/实录回归.md)

## 使用前确认

- 已在 Apple 芯片 Mac、Screen Studio 4.2.1-5132 上实测。构建需要 macOS 13 及以上、Xcode 命令行工具和支持内置 WebSocket 的 Node.js 22 或更新版本。其他版本、Intel Mac 及企业受管设备未全面验证。
- 首次构建使用「应用程序」中的官方 Screen Studio，避免安装多个副本。中文入口会在个人应用程序目录生成，独立本机签名。请在自己的 Mac 上构建，不要转发已构建的启动器。
- 启动时核验官方签名，通过匿名管道处理本地界面。原生菜单功能还会短暂启用本机回环地址的随机调试端口，核对新进程并等待调试入口关闭确认。仅在可信环境使用。如组织禁止调试，请使用官方应用。安装和词典更新不写入官方应用。可选系统面板语言调整另需本人授权。
- 使用者自行决定系统权限。安装 Skill、创建启动器、首次使用录制能力是三个不同的步骤。默认不会代点授权、自动清空权限或开始录音录像。

## 安装与使用

在支持本地文件和命令执行的 AI 工具中复制下面这段话。也可以从正式版附件下载 macOS ZIP，核对同版 SHA256SUMS.txt，解压后将含 SKILL.md 的完整文件夹交给 AI 工具安装。

> 请从 GitHub 仓库「chenshao1998/screen-studio-chinese」安装最新正式版 Skill。先检查兼容性，核对安装包的 SHA-256 校验值，阅读技能说明并保留已有配置。安装后确认当前 AI 工具能识别它，告诉我版本和用法。只安装，不运行具体任务。权限不足、不兼容或校验未通过时请停止并说明原因。

安装好 Skill 后可单独提出「检查我的 Mac，给 Screen Studio 安装中文启动器，保留官方原版和当前设置，不开始录制」。

在已解压的 Skill 根目录，也可按需执行以下命令。

| 目的 | 命令 |
|---|---|
| 检查版本、签名及当前启动快照 | `zsh scripts/localize.sh --check-only` |
| 首次构建或复用兼容入口 | `zsh scripts/localize.sh --install` |
| 打开已安装的中文入口 | `zsh scripts/localize.sh --launch` |
| 只更新中文数据 | `zsh scripts/localize.sh --update` |
| 回退上一份中文数据 | `zsh scripts/localize.sh --rollback` |
| 查看应用代理设置 | `zsh scripts/localize.sh --proxy status` |

## 怎样避免重复授权

1. 每次都使用同一个「Screen Studio 中文版」入口。首次按实际需要允许录屏、辅助功能、麦克风或摄像头。保存工作后按系统提示正常重开。
2. 补译或改代理时复用原入口。兼容版本重复安装只更新数据，缺少旧入口但仍有使用记录时会停止并提示找回原包。不要反复卸载重装或重新签名。
3. 如果开关已开但应用仍提示，先核对当前进程的权限快照。需要进一步诊断时用 `zsh scripts/localize.sh --permissions`，仅查询本入口的录屏和辅助功能记录，无法读取时不额外索取系统访问权。签名不匹配时先找回原启动器，按 [权限说明](SKILL.md) 处理。系统更新、迁移到新机器、换签名或系统自身提醒仍可能要求本人确认。

## 更新、恢复与限制

> 请将当前 AI 工具中来自 GitHub 仓库「chenshao1998/screen-studio-chinese」的 Skill 更新到最新正式版。已是最新版就跳过。更新前检查兼容性，核对安装包的 SHA-256 校验值，备份现有配置并保留回退方式。更新后确认能识别它并报告版本。只更新，不运行具体任务。权限不足、不兼容或校验未通过时请停止并说明原因。

正常退出后直接打开官方版可切回原界面。移除中文入口用 `zsh scripts/localize.sh --uninstall`，会移至用户资源库的备份目录并保留数据。引擎迁移需单独同意并保留旧包。按住 Option 双击中文入口可修改本机代理端口。

本版验证了短时实录、两路音频混音、画中画、MP4 导出和保存及关闭确认。未对所有版本或长时间录制做保证。保存窗口顶部英文标题按设计保留。用户输入、设备名称、项目名及部分系统提示不翻译。实录测试另需 Python 3、NumPy 和 FFmpeg，网页测试使用 jsdom 26.1.0。

引擎许可及署名见 [MIT 许可](assets/engine/LICENSE)。本项目与 Screen Studio 官方无隶属关系。

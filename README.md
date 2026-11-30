# 可露希尔 Codex

[![GitHub Public](https://img.shields.io/badge/GitHub-Public-181717?logo=github)](https://github.com/Unicorn-beep/keluxier-codex)
[![Code License: MIT](https://img.shields.io/badge/code_license-MIT-yellow.svg)](LICENSE)
[![Font License: OFL 1.1](https://img.shields.io/badge/font_license-OFL--1.1-blue.svg)](assets/runtime/fonts/LICENSE-FONT)
[![Third-party Assets: Arknights / HyperGryph](https://img.shields.io/badge/assets-Arknights%20%2F%20HyperGryph-red.svg)](NOTICE.md)
[![Platform: macOS](https://img.shields.io/badge/platform-macOS-lightgrey.svg)](#从零构建增强版)

把 `dsh-closure-skin` 与 `dsh-closure-pet` 中的可露希尔主题、桌宠、语音和状态展示适配到 Codex Desktop 的个人同人项目。

![可露希尔 Codex 主界面预览](assets/preview/codex-closure-main.png)

## 这不是下载即用的安装包

本仓库是**源码与适配资源仓库**，不是预编译的 `.app`、`.dmg` 或一键安装包。GitHub 仓库中不包含官方 Codex 应用本体，因此下载仓库后不能直接双击获得完整增强版。

要获得包含主题、桌宠、语音、右键控制台和思考面板的完整版本，需要：

1. 使用 macOS。
2. 本机已经安装官方 Codex。
3. 本机具备 Node.js、npm、`ditto`、`plutil` 和 `codesign`。
4. 在仓库目录运行 `CLOSURE_REPLACE=1 bash scripts/build-app.sh`。
5. 等待脚本在 `~/Applications/Codex Closure.app` 生成本地增强副本。

只复制 `assets/pet/` 或运行 `scripts/install-pet.sh`，得到的是**官方 Codex 原生桌宠**，不包含完整增强版功能。

> 本项目不是 OpenAI、DeepSeek、《明日方舟》或鹰角网络的官方项目。角色美术和音频权利归原权利人所有，详见 [NOTICE.md](NOTICE.md)。

## 效果预览

主界面效果：CRT 扫描线、紫青色主题、可露希尔桌宠、峰谷状态挂牌和底部输入区。

![可露希尔 Codex 主界面效果](assets/preview/codex-closure-main.png)

桌宠精灵与左右视线帧：

![可露希尔宠物精灵预览](assets/pet/preview.png)

预览图已裁去对话历史、项目名称和文件路径。

## 功能

- **可露希尔桌宠**：Codex v2 宠物精灵，包含待机、移动、挥手、跳跃、失败、等待、运行、审阅和左右视线动画。
- **主窗口增强层**：紫罗兰与青色的 CRT 风格、扫描线、全局配色和像素字体。
- **卫戍控制台**：右键桌宠可调整大小、位置、透明度、镜像、吸附、气泡、声音、语音、思考面板、硬件挂牌和主题。
- **思考流面板**：从 Codex 实时事件中显示推理摘要或可用的推理文本。
- **日语人物语音**：默认启用日语语音和点击音效，随机台词优先选择有配音的条目。
- **本地状态服务**：显示当前峰谷时段、当日 token 与估算费用、DeepSeek 余额和 CPU/内存状态。
- **独立应用副本**：构建脚本默认创建 `~/Applications/Codex Closure.app`，不改动官方 `/Applications/ChatGPT.app`。

## 目录

```text
src/overlay/            渲染器注入层与打包准备脚本
src/host/               仅监听 127.0.0.1 的本地状态服务
assets/pet/             Codex 官方格式的宠物、主题和预览
assets/runtime/         音效、日语语音和字体
assets/app/             应用图标与签名 entitlement
scripts/                构建和宠物安装脚本
```

## 从零构建增强版

只支持 macOS，并且要求本机已经安装官方 Codex Desktop。构建过程不会重新编译 Codex，而是复制本机官方应用，向副本的 `app.asar` 注入本项目资源，然后重新打包和本机签名。

当前没有可直接下载的成品应用，请按下面的步骤构建。

### 1. 检查环境

需要 Node.js 20 或更高版本、Git 和 Xcode Command Line Tools。构建脚本会优先使用 `npm`，其次使用 `pnpm`，也会自动查找 Codex Desktop 自带的 pnpm 运行时。建议至少预留 5 GB 磁盘空间。

```bash
node --version
git --version
xcode-select -p
ls -d /Applications/ChatGPT.app
```

如果 `xcode-select -p` 提示未安装命令行工具，先执行：

```bash
xcode-select --install
```

如果官方 Codex 不在 `/Applications/ChatGPT.app`，请找到实际路径，并在构建时通过 `CLOSURE_SOURCE_APP` 指定。

### 2. 克隆并进入仓库

```bash
git clone git@github.com:Unicorn-beep/keluxier-codex.git
cd keluxier-codex
```

也可以使用 GitHub Desktop 或本机现有的仓库副本。

### 3. 可选：先检查注入代码

这一步不会修改应用：

```bash
node --check src/overlay/closure-overlay.js
node --check src/host/server.js
node --check src/overlay/prepare-package.mjs
```

### 4. 执行构建

首次构建：

```bash
bash scripts/build-app.sh
```

如果 `~/Applications/Codex Closure.app` 已经存在，需要重新构建时：

```bash
CLOSURE_REPLACE=1 bash scripts/build-app.sh
```

`CLOSURE_REPLACE=1` 会先把旧版本移动到 `.work/backups/`，再创建新版本。不要使用 `sudo` 运行构建脚本。

构建过程会依次完成：

1. 复制 `/Applications/ChatGPT.app` 到 `~/Applications/Codex Closure.app`。
2. 解包应用副本中的 `app.asar`。
3. 向 preload、early-bootstrap 和渲染页面加入可露希尔注入层。
4. 复制宠物、主题、字体、音效、日语语音和本地服务。
5. 使用 `@electron/asar` 重新打包。
6. 修正 `ElectronAsarIntegrity`，避免启动时被 ASAR 校验拦截。
7. 修改副本名称、Bundle ID 和图标。
8. 使用本机临时签名重新签名应用。

构建成功后会显示：

```text
Built /Users/<你的用户名>/Applications/Codex Closure.app
ASAR integrity: <哈希>
Build workspace kept at .../.work/build.<随机后缀>
```

临时构建目录默认保留，便于排查失败原因。

### 5. 启动与验证

```bash
open -na "$HOME/Applications/Codex Closure.app"
```

如果 macOS 首次阻止打开本机签名应用，请前往 **系统设置 → 隐私与安全性**，允许打开 `Codex Closure`。

启动几秒后检查本地状态服务：

```bash
curl -sS http://127.0.0.1:17361/health
```

正常结果类似：

```json
{"ok":true,"pid":12345,"parentPid":12300}
```

默认参数：

```text
官方应用：/Applications/ChatGPT.app
输出应用：~/Applications/Codex Closure.app
标识符： local.unicorn-beep.codex-closure
构建目录：<仓库>/.work/build.<随机后缀>
旧版本备份：<仓库>/.work/backups/
```

### 6. 自定义路径和标识符

可以覆盖默认值：

```bash
CLOSURE_SOURCE_APP="/Applications/ChatGPT.app" \
CLOSURE_TARGET_APP="$HOME/Applications/Codex Closure.app" \
CLOSURE_BUNDLE_ID="local.example.codex-closure" \
CLOSURE_REPLACE=1 \
bash scripts/build-app.sh
```

增强版不会自动跟随 Codex 更新。官方 Codex 升级后，需要重新执行构建。

### 7. 常见构建问题

`npm: command not found`：不需要为此单独安装 npm。脚本会自动尝试系统 `pnpm` 和 Codex Desktop 自带的 pnpm 运行时；仍然失败时再安装 Node.js LTS。

`Missing required command`：按提示安装缺失命令。`ditto`、`plutil` 和 `codesign` 通常由 macOS 或 Xcode Command Line Tools 提供。

`Official Codex app not found`：使用 `CLOSURE_SOURCE_APP="/实际路径/ChatGPT.app"` 指定官方应用。

`Target already exists`：关闭现有 `Codex Closure` 后，使用 `CLOSURE_REPLACE=1 bash scripts/build-app.sh`。旧版本会保留在 `.work/backups/`。

应用启动失败或没有桌宠：先查看 `~/.codex/closure-host.log`，再检查构建输出中 `.work/build.<随机后缀>` 目录。官方 Codex 更新后，旧注入层可能因页面结构变化失效，需要重新构建。

## 只安装官方宠物

如果只需要 Codex 原生宠物，不需要整页增强层：

```bash
bash scripts/install-pet.sh
```

然后打开 **Settings → Pets → Refresh**，选择「可露希尔」。主题字段见 [assets/pet/theme.json](assets/pet/theme.json)。

这种方式只安装 `assets/pet/pet.json` 和精灵图，不会安装 `src/overlay/`、`src/host/`、日语语音或右键控制台。

## 数据与网络

- 本地状态服务只绑定到 `127.0.0.1:17361`。
- 设置保存在 `~/.codex/.closure-codex.json`，宠物位置保存在 Codex 的 localStorage。
- 余额查询会读取 `~/.codex/config.toml` 中已有的 DeepSeek 密钥，只请求 `https://api.deepseek.com/user/balance`。
- 本项目不上传设置、聊天内容或密钥。
- 若不需要余额展示，可以在后续版本中关闭或移除对应请求。

## 已知限制

- 这是对本地已安装 Codex 的注入副本，不是独立重新实现的 Codex。
- 上游的直播、后台保活或可编辑设置页等后续版本不在本次移植范围内。
- Codex 的推理事件是否包含原始文本取决于当前模型、版本和会话设置；缺失时面板会保持等待状态。
- 第三方应用更新可能改变 DOM、事件名称或 ASAR 结构，使注入层失效。
- 只有 macOS 构建路径经过验证，Windows 和 Linux 未测试。

## 版权

项目代码按 MIT 许可证提供。角色形象、动画、游戏截图、音效与语音是《明日方舟》相关第三方素材或基于其素材的二次创作，版权归鹰角网络（HyperGryph）及相关权利人所有。本项目不拥有这些素材，也未获得权利人的单独授权；仓库公开不代表这些素材获得授权或许可。

## 许可证与资产标识

| 标识 | 适用范围 | 说明 |
| --- | --- | --- |
| [MIT](LICENSE) | 移植适配代码 | 可复用、修改和分发，但必须保留版权与许可声明 |
| [OFL 1.1](assets/runtime/fonts/LICENSE-FONT) | Fusion Pixel、Orbitron 字体 | 遵循 SIL Open Font License，分发时保留完整许可 |
| [Arknights / HyperGryph](NOTICE.md) | 角色美术、动画、音效和语音 | 第三方版权素材，不属于本项目；本项目不拥有权利，也不授予任何使用许可 |
| [Unofficial](NOTICE.md) | 项目整体 | 与 OpenAI、DeepSeek、鹰角网络均无隶属或授权关系 |

上游项目：

- https://github.com/fengshiyangrouguan/dsh-closure-skin
- https://github.com/fengshiyangrouguan/dsh-closure-pet


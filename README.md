# 可露希尔 Codex

把 `dsh-closure-skin` 与 `dsh-closure-pet` 中的可露希尔主题、桌宠、语音和状态展示适配到 Codex Desktop 的个人同人项目。

![可露希尔 Codex 预览](assets/preview/codex-closure-preview.png)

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

## 构建增强版

只支持 macOS，并且要求本机已经安装官方 Codex Desktop。

当前没有可直接下载的成品应用。下面的命令会读取本机官方 Codex，生成一个独立的本地增强副本：

```bash
node --check src/overlay/closure-overlay.js
node --check src/host/server.js
CLOSURE_REPLACE=1 bash scripts/build-app.sh
```

默认参数：

```text
官方应用：/Applications/ChatGPT.app
输出应用：~/Applications/Codex Closure.app
标识符： local.unicorn-beep.codex-closure
```

可以覆盖：

```bash
CLOSURE_SOURCE_APP="/Applications/ChatGPT.app" \
CLOSURE_TARGET_APP="$HOME/Applications/Codex Closure.app" \
CLOSURE_BUNDLE_ID="local.example.codex-closure" \
CLOSURE_REPLACE=1 \
bash scripts/build-app.sh
```

脚本会复制官方应用，解包副本的 `app.asar`，注入预加载层与运行时资源，重新打包、修正 ASAR 完整性哈希并进行本机临时签名。正式运行前，macOS 可能仍要求首次打开本地签名应用。

增强版不会自动跟随 Codex 更新。官方 Codex 升级后，需要重新执行构建。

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

项目代码按 MIT 许可证提供。角色形象、动画、游戏截图、音效与语音不属于 MIT 授权范围，仅限个人学习与同人使用。不得商业售卖、牟利或未经授权再分发。

上游项目：

- https://github.com/fengshiyangrouguan/dsh-closure-skin
- https://github.com/fengshiyangrouguan/dsh-closure-pet


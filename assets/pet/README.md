# 可露希尔 · Codex 移植版

这是把 `dsh-closure-skin` 与 `dsh-closure-pet` 的可露希尔角色美术迁入 Codex 官方自定义宠物格式后的资源包。完整视觉效果与交互由仓库根目录的增强版注入层提供。

## 已实现

- Codex v2 宠物精灵图，尺寸为 1536×2288，透明背景。
- 9 行状态动画：待机、向右移动、向左移动、挥手、跳跃、失败、等待、运行、审阅。
- 2 行左右视线，宠物会朝鼠标指针方向看。
- 完整增强版默认启用日语语音；随机台词会优先选择有配音的条目。
- 深色与浅色 Codex 外观配色，使用原项目的紫罗兰主色、青色终端强调与 CRT 背景。
- 代码字体优先使用 Cascadia Mono / JetBrains Mono，界面字体优先使用苹方。

## 安装位置

宠物已经安装到：

```text
~/.codex/pets/closure-codex/
```

若要在其他 Codex 安装中使用：

1. 打开 **Settings → Pets**。
2. 点击 **Refresh**，选择「可露希尔」。
3. 进入 **Settings → Appearance**，按 `theme.json` 中的颜色与字体填写深色/浅色主题。

## 范围说明

Codex 原生设置没有 DSH 那样的任意渲染器 CSS 注入接口，因此只安装宠物资源包时，以下效果不可用：

- 全界面扫描线与 CRT 纹理
- 导航栏像素图标替换
- 自定义右键设置面板
- DSH 的余额、计费、事件气泡和语音联动

仓库根目录的 `Codex Closure.app` 构建流程通过隔离的应用副本补充扫描线、右键控制台、余额、计费、事件气泡、语音和思考面板。直接安装本目录时，只使用 Codex 官方支持的宠物、外观、字体和语义色。

## 版权与使用边界

角色美术与音频权利归《明日方舟》及鹰角网络（HyperGryph）所有。本项目仅供个人学习、技术交流与同人二创，禁止商业售卖、牟利或未经授权的分发转载。插件代码遵循原仓库的 MIT 许可证，字体遵循各自 OFL 许可证；完整声明见上游仓库。

- https://github.com/fengshiyangrouguan/dsh-closure-skin
- https://github.com/fengshiyangrouguan/dsh-closure-pet

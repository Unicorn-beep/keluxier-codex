(() => {
  "use strict";

  if (window.top !== window || window.__closureCodexLoaded) return;
  const initialRoute = new URL(window.location.href).searchParams.get("initialRoute");
  if (initialRoute === "/avatar-overlay") return;
  window.__closureCodexLoaded = true;

  const API = "http://127.0.0.1:17361";
  const ASSETS = "./closure/";
  const STORAGE_KEY = "closure-codex-settings-v1";
  const POS_KEY = "closure-codex-position-v1";
  const FRAME_W = 192;
  const FRAME_H = 208;
  const ROWS = {
    idle: { row: 0, frames: 6, ms: 125 },
    runningRight: { row: 1, frames: 8, ms: 120 },
    runningLeft: { row: 2, frames: 8, ms: 120 },
    waving: { row: 3, frames: 4, ms: 145 },
    jumping: { row: 4, frames: 5, ms: 140 },
    failed: { row: 5, frames: 8, ms: 145 },
    waiting: { row: 6, frames: 6, ms: 150 },
    running: { row: 7, frames: 6, ms: 120 },
    review: { row: 8, frames: 6, ms: 150 },
    lookRight: { row: 9, frames: 8, ms: 400 },
    lookLeft: { row: 10, frames: 8, ms: 400 },
  };
  const DEFAULTS = {
    visible: true,
    size: 184,
    opacity: 1,
    mirror: "auto",
    snapStrength: 100,
    bubble: true,
    bubbleScale: 100,
    bubbleTiers: true,
    sound: true,
    volume: 0.62,
    voice: true,
    voiceLang: "ja",
    voiceVolume: 0.7,
    plate: false,
    platePosition: "below",
    lowThreshold: 10,
    idleChatterMinutes: 5,
    idleChatterChance: 0.35,
    reasoning: true,
    reasoningFontSize: 12,
    theme: true,
  };
  const DIALOGUES = [
    "今天也辛苦了，博士。",
    "博士，别忘了给我买点零食哦~",
    "采购部这么多种类的零食，当然是有特殊渠道才能买到啦！",
    "预算的事……再想想办法吧。",
    "让我想想……",
  ];

  let settings = { ...DEFAULTS };
  let hostState = null;
  let voiceManifest = null;
  let currentAudio = null;
  let currentState = "idle";
  let frameIndex = 0;
  let frameStartedAt = 0;
  let animationFrame = 0;
  let reasoningText = "";
  let assistantText = "";
  let bubbleTimer = 0;
  let reasoningTimer = 0;
  let drag = null;
  let panelOpen = false;
  let stateTimer = 0;
  let soundBuffers = null;
  let audioContext = null;
  let lastBalanceWasLow = false;

  let pet;
  let sprite;
  let bubble;
  let bubbleBody;
  let reasoningPanel;
  let reasoningBody;
  let hardwarePlate;
  let panel;
  let toast;
  let valleySticker;
  let idleChatterTimer = 0;

  loadSettings();

  function loadSettings() {
    try {
      const value = JSON.parse(localStorage.getItem(STORAGE_KEY) || "{}");
      if (value && typeof value === "object") settings = { ...settings, ...value };
    } catch {}
    try {
      const position = JSON.parse(localStorage.getItem(POS_KEY) || "null");
      if (position && Number.isFinite(position.x) && Number.isFinite(position.y)) {
        settings.x = position.x;
        settings.y = position.y;
      }
    } catch {}
  }

  function saveSettings() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(settings));
    } catch {}
    fetch(`${API}/settings`, {
      method: "PUT",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ settings }),
    }).catch(() => {});
  }

  function savePosition() {
    const rect = pet.getBoundingClientRect();
    settings.x = Math.round(rect.left);
    settings.y = Math.round(rect.top);
    try {
      localStorage.setItem(POS_KEY, JSON.stringify({ x: settings.x, y: settings.y }));
    } catch {}
  }

  function css() {
    return `
      :root {
        --closure-bg: #0a0b16;
        --closure-panel: #101227;
        --closure-panel-2: #1a1d40;
        --closure-ink: #f4f0ff;
        --closure-muted: #b4aecb;
        --closure-accent: #7e0ee4;
        --closure-accent-2: #35e0d0;
        --closure-danger: #ff2e63;
        --closure-success: #35e0d0;
      }

      @font-face {
        font-family: "CLSR Pixel";
        src: url("${ASSETS}fonts/closure-proportional.woff2") format("woff2");
        font-display: swap;
      }

      @font-face {
        font-family: "CLSR Pixel Mono";
        src: url("${ASSETS}fonts/closure-monospaced.woff2") format("woff2");
        font-display: swap;
      }

      @font-face {
        font-family: "CLSR Display";
        src: url("${ASSETS}fonts/closure-display.woff2") format("woff2");
        font-weight: 900;
        font-display: swap;
      }

      html.codex-closure-theme {
        color-scheme: dark !important;
        --color-background-primary: #0a0b16 !important;
        --color-background-primary-soft: rgb(16 18 39 / 82%) !important;
        --color-background-primary-soft-alpha: rgb(16 18 39 / 92%) !important;
        --color-background-secondary: #101227 !important;
        --color-background-secondary-soft: #181a38 !important;
        --color-background-elevated-primary: #151838 !important;
        --color-surface: #0d0f20 !important;
        --color-surface-elevated: #181a38 !important;
        --color-text-primary: #f4f0ff !important;
        --color-text-secondary: #bbb5d3 !important;
        --color-text-tertiary: #8882a6 !important;
        --color-border: rgb(126 14 228 / 28%) !important;
        --color-border-subtle: rgb(126 14 228 / 16%) !important;
        --color-border-strong: rgb(126 14 228 / 50%) !important;
        --color-accent: #7e0ee4 !important;
        --accent-color: #7e0ee4 !important;
        --app-shell-sidebar-divider: transparent !important;
        --app-shell-main-content-border-width: 0px !important;
        --app-shell-sidebar-docked-background:
          linear-gradient(180deg, rgb(28 13 46 / 95%), rgb(16 16 42 / 95%)) !important;
        --app-shell-page-window-fill:
          radial-gradient(90% 65% at 82% 8%, rgb(126 14 228 / 9%), transparent 70%),
          linear-gradient(180deg, rgb(27 11 44 / 93%), rgb(8 10 24 / 98%)) !important;
      }

      html.codex-closure-theme body {
        background:
          radial-gradient(140% 90% at 50% 112%, rgb(66 58 216 / 20%), transparent 68%),
          radial-gradient(90% 65% at 82% 8%, rgb(126 14 228 / 9%), transparent 70%),
          linear-gradient(180deg, #1b0b2c 0%, #15183f 68%, #080a18 100%) !important;
      }

      html.codex-closure-theme body::before {
        content: "";
        position: fixed;
        inset: 0;
        z-index: 2147480000;
        pointer-events: none;
        background:
          radial-gradient(circle at 82% 8%, rgb(126 14 228 / 12%), transparent 32%),
          radial-gradient(circle at 10% 92%, rgb(53 224 208 / 5%), transparent 30%),
          repeating-linear-gradient(0deg, transparent 0 3px, rgb(255 255 255 / 1.2%) 3px 4px);
        mix-blend-mode: screen;
      }

      html.codex-closure-theme main {
        border-left-width: 0 !important;
        outline: none !important;
      }

      html.codex-closure-theme [data-app-shell-surface-backing="true"]::after {
        box-shadow: none !important;
      }

      html.codex-closure-theme ::selection {
        background: rgb(126 14 228 / 36%);
        color: #fff;
      }

      #codex-closure-pet,
      #codex-closure-bubble,
      #codex-closure-reasoning,
      #codex-closure-hardware,
      #codex-closure-panel,
      #codex-closure-toast,
      #codex-closure-valley {
        font-family: "PingFang SC", "Microsoft YaHei", sans-serif;
        box-sizing: border-box;
      }

      #codex-closure-pet {
        position: fixed;
        left: 0;
        top: 0;
        width: 184px;
        height: 199.33px;
        z-index: 2147482101;
        cursor: grab;
        opacity: 0;
        touch-action: none;
        user-select: none;
        transition: opacity .2s ease;
        filter: drop-shadow(0 14px 18px rgb(0 0 0 / 34%));
      }

      #codex-closure-pet:hover {
        filter: drop-shadow(0 0 8px rgb(126 14 228 / 38%)) drop-shadow(0 14px 18px rgb(0 0 0 / 34%));
      }

      #codex-closure-pet.dragging {
        cursor: grabbing;
        transition: none;
      }

      #codex-closure-sprite {
        width: 100%;
        height: 100%;
        background-image: url("${ASSETS}spritesheet.webp");
        background-repeat: no-repeat;
        background-size: 800% 1100%;
        image-rendering: pixelated;
        transform-origin: center bottom;
      }

      #codex-closure-bubble {
        position: fixed;
        z-index: 2147482100;
        max-width: min(560px, calc(100vw - 32px));
        padding: 10px 12px 9px;
        border: 2px solid rgb(126 14 228 / 55%);
        border-radius: 4px;
        color: #dcebff;
        background:
          linear-gradient(135deg, rgb(126 14 228 / 10%), transparent 42%),
          rgb(9 10 24 / 97%);
        box-shadow: 5px 5px 0 rgb(0 0 0 / 38%), inset 0 0 0 1px rgb(53 224 208 / 12%);
        font-size: 12px;
        line-height: 1.55;
        opacity: 0;
        pointer-events: none;
        transform: translateY(7px) scale(.97);
        transition: opacity .16s ease, transform .16s ease;
      }

      #codex-closure-bubble.visible {
        opacity: 1;
        transform: none;
      }

      #codex-closure-bubble::after {
        content: "";
        position: absolute;
        bottom: -8px;
        width: 12px;
        height: 8px;
        background: #0b1626;
        border-right: 2px solid rgb(126 14 228 / 55%);
        border-bottom: 2px solid rgb(126 14 228 / 55%);
        transform: skewX(-32deg);
      }

      .closure-bubble-title {
        color: var(--closure-accent-2);
        letter-spacing: .08em;
        font-weight: 700;
        font-size: 10px;
        text-transform: uppercase;
      }

      .closure-bubble-main {
        color: var(--closure-ink);
        white-space: pre-wrap;
        overflow-wrap: anywhere;
      }

      .closure-bubble-meta {
        margin-top: 4px;
        color: var(--closure-muted);
        font-size: 10px;
      }

      #codex-closure-reasoning {
        position: fixed;
        z-index: 2147482090;
        display: none;
        width: min(560px, calc(100vw - 32px));
        max-height: 300px;
        color: var(--closure-ink);
        background: rgb(8 17 30 / 96%);
        border: 1px solid #2c4b69;
        border-left: 3px solid var(--closure-accent);
        box-shadow: 0 12px 34px rgb(0 0 0 / 38%);
        backdrop-filter: blur(12px);
      }

      #codex-closure-reasoning.visible {
        display: block;
      }

      .closure-reasoning-head {
        display: flex;
        align-items: center;
        justify-content: space-between;
        gap: 12px;
        padding: 7px 10px;
        color: var(--closure-accent-2);
        border-bottom: 1px solid #213c57;
        font-size: 11px;
        letter-spacing: .05em;
      }

      #codex-closure-reasoning-body {
        max-height: 252px;
        overflow: auto;
        padding: 9px 11px 12px;
        color: #bdcce1;
        white-space: pre-wrap;
        overflow-wrap: anywhere;
        font-size: 12px;
        line-height: 1.6;
        scrollbar-color: #315873 transparent;
      }

      #codex-closure-hardware {
        position: fixed;
        z-index: 2147482099;
        display: none;
        min-width: 150px;
        padding: 7px 9px;
        color: #cce3fa;
        background: rgb(10 20 35 / 91%);
        border: 1px solid #294966;
        box-shadow: 3px 3px 0 rgb(0 0 0 / 30%);
        font: 10px/1.45 "Cascadia Mono", "SFMono-Regular", monospace;
        pointer-events: none;
      }

      #codex-closure-hardware.visible {
        display: block;
      }

      #codex-closure-panel {
        position: fixed;
        z-index: 2147482200;
        display: none;
        width: 290px;
        max-height: calc(100vh - 28px);
        overflow: auto;
        padding: 13px 14px;
        color: var(--closure-ink);
        background: rgb(9 18 32 / 98%);
        border: 1px solid #315574;
        box-shadow: 7px 7px 0 rgb(0 0 0 / 38%), 0 20px 48px rgb(0 0 0 / 40%);
        backdrop-filter: blur(16px);
      }

      #codex-closure-panel.visible {
        display: block;
      }

      .closure-panel-title {
        display: flex;
        justify-content: space-between;
        align-items: center;
        margin-bottom: 10px;
        color: var(--closure-accent);
        font-size: 12px;
        font-weight: 700;
        letter-spacing: .08em;
      }

      .closure-panel-title small {
        color: var(--closure-muted);
        font-size: 9px;
        font-weight: 400;
      }

      .closure-row {
        display: grid;
        grid-template-columns: 80px 1fr;
        align-items: center;
        gap: 8px;
        min-height: 31px;
        border-top: 1px solid rgb(126 14 228 / 14%);
        color: var(--closure-muted);
        font-size: 11px;
      }

      .closure-row input[type="range"] {
        width: 100%;
        accent-color: var(--closure-accent);
      }

      .closure-row select,
      .closure-row input[type="number"] {
        min-width: 0;
        padding: 2px 5px;
        color: var(--closure-ink);
        background: #12223a;
        border: 1px solid #2b4a68;
        border-radius: 2px;
        font: inherit;
      }

      .closure-toggle {
        justify-self: end;
        padding: 3px 11px;
        color: #c8d8e9;
        background: #13233b;
        border: 1px solid #355776;
        border-radius: 2px;
        cursor: pointer;
        font: inherit;
      }

      .closure-toggle.on {
        color: #03121e;
        background: var(--closure-accent);
        border-color: var(--closure-accent);
      }

      .closure-actions {
        display: flex;
        gap: 6px;
        margin-top: 11px;
      }

      .closure-actions button {
        flex: 1;
        padding: 5px;
        color: #c8d8e9;
        background: #102036;
        border: 1px solid #294a67;
        border-radius: 2px;
        cursor: pointer;
        font: inherit;
      }

      #codex-closure-toast {
        position: fixed;
        left: 50%;
        bottom: 34px;
        z-index: 2147482300;
        display: none;
        max-width: min(620px, calc(100vw - 32px));
        padding: 7px 12px;
        color: #dcebff;
        background: rgb(7 17 30 / 96%);
        border: 1px solid #315574;
        box-shadow: 4px 4px 0 rgb(0 0 0 / 32%);
        transform: translateX(-50%);
        font-size: 11px;
      }

      #codex-closure-toast.visible {
        display: block;
      }

      #codex-closure-valley {
        position: fixed;
        z-index: 2147482098;
        display: none;
        padding: 3px 7px;
        color: #05210f;
        background:
          repeating-linear-gradient(-45deg, rgb(34 197 94 / 86%) 0 6px, rgb(134 239 172 / 86%) 6px 12px);
        border: 1px solid #86efac;
        box-shadow: 3px 3px 0 rgb(0 0 0 / 28%);
        font: 700 10px/1.2 "Cascadia Mono", monospace;
        letter-spacing: .06em;
        pointer-events: none;
      }

      #codex-closure-valley.visible {
        display: block;
      }

      .closure-dialogues {
        width: 100%;
        min-height: 70px;
        resize: vertical;
        padding: 5px 6px;
        color: #dcebff;
        background: #0e1b2e;
        border: 1px solid #294967;
        border-radius: 2px;
        font: 11px/1.5 "PingFang SC", sans-serif;
      }

      html.closure-dragging,
      html.closure-dragging body {
        user-select: none !important;
        cursor: grabbing !important;
      }
    `;
  }

  function createStyle() {
    const style = document.createElement("style");
    style.id = "codex-closure-style";
    style.textContent = css();
    document.head.appendChild(style);
  }

  function createPetDom() {
    pet = document.createElement("div");
    pet.id = "codex-closure-pet";
    pet.title = "可露希尔 · 左键互动 / 拖动；右键设置";
    sprite = document.createElement("div");
    sprite.id = "codex-closure-sprite";
    pet.appendChild(sprite);

    bubble = document.createElement("div");
    bubble.id = "codex-closure-bubble";
    bubble.innerHTML =
      '<div class="closure-bubble-title">CLOSURE / TERMINAL</div>' +
      '<div class="closure-bubble-main"></div>' +
      '<div class="closure-bubble-meta"></div>';
    bubbleBody = bubble.querySelector(".closure-bubble-main");

    reasoningPanel = document.createElement("div");
    reasoningPanel.id = "codex-closure-reasoning";
    reasoningPanel.innerHTML =
      '<div class="closure-reasoning-head"><span>可露希尔正在思考</span><span>REASONING STREAM</span></div>' +
      '<div id="codex-closure-reasoning-body"></div>';
    reasoningBody = reasoningPanel.querySelector("#codex-closure-reasoning-body");

    hardwarePlate = document.createElement("div");
    hardwarePlate.id = "codex-closure-hardware";

    panel = document.createElement("div");
    panel.id = "codex-closure-panel";
    panel.innerHTML = panelHtml();

    toast = document.createElement("div");
    toast.id = "codex-closure-toast";

    valleySticker = document.createElement("div");
    valleySticker.id = "codex-closure-valley";
    valleySticker.textContent = "VALLEY // -50%";

    document.body.append(pet, bubble, reasoningPanel, hardwarePlate, panel, toast, valleySticker);
  }

  function panelHtml() {
    return `
      <div class="closure-panel-title"><span>可露希尔 · 卫戍控制台</span><small>CLSR//OS</small></div>
      <label class="closure-row"><span>显示桌宠</span><button class="closure-toggle" data-toggle="visible"></button></label>
      <label class="closure-row"><span>镜像</span>
        <select data-setting="mirror">
          <option value="auto">自动</option>
          <option value="always">始终</option>
          <option value="never">不镜像</option>
        </select>
      </label>
      <label class="closure-row"><span>大小</span><input data-setting="size" type="range" min="80" max="224" step="4"></label>
      <label class="closure-row"><span>透明度</span><input data-setting="opacity" type="range" min=".3" max="1" step=".05"></label>
      <label class="closure-row"><span>吸附强度</span><input data-setting="snapStrength" type="range" min="0" max="200" step="5"></label>
      <label class="closure-row"><span>像素气泡</span><button class="closure-toggle" data-toggle="bubble"></button></label>
      <label class="closure-row"><span>分级字体</span><button class="closure-toggle" data-toggle="bubbleTiers"></button></label>
      <label class="closure-row"><span>气泡大小</span><input data-setting="bubbleScale" type="range" min="50" max="200" step="5"></label>
      <label class="closure-row"><span>音效</span><button class="closure-toggle" data-toggle="sound"></button></label>
      <label class="closure-row"><span>音效音量</span><input data-setting="volume" type="range" min="0" max="1" step=".05"></label>
      <label class="closure-row"><span>语音</span><button class="closure-toggle" data-toggle="voice"></button></label>
      <label class="closure-row"><span>语音语言</span>
        <select data-setting="voiceLang"><option value="zh">中文</option><option value="ja">日语</option></select>
      </label>
      <label class="closure-row"><span>语音音量</span><input data-setting="voiceVolume" type="range" min="0" max="1" step=".05"></label>
      <label class="closure-row"><span>思考内容</span><button class="closure-toggle" data-toggle="reasoning"></button></label>
      <label class="closure-row"><span>思考字号</span><input data-setting="reasoningFontSize" type="range" min="10" max="18" step="1"></label>
      <label class="closure-row"><span>硬件挂牌</span><button class="closure-toggle" data-toggle="plate"></button></label>
      <label class="closure-row"><span>挂牌位置</span>
        <select data-setting="platePosition"><option value="below">下方</option><option value="above">上方</option></select>
      </label>
      <label class="closure-row"><span>低余额阈值</span><input data-setting="lowThreshold" type="number" min="0" max="9999" step="1"></label>
      <label class="closure-row"><span>闲时间隔/分</span><input data-setting="idleChatterMinutes" type="number" min="0" max="240" step="1"></label>
      <label class="closure-row"><span>闲时触发率</span><input data-setting="idleChatterChance" type="number" min="0" max="1" step=".05"></label>
      <label class="closure-row"><span>全局主题</span><button class="closure-toggle" data-toggle="theme"></button></label>
      <label class="closure-row" style="grid-template-columns:1fr"><span>交互台词（每行一条）</span>
        <textarea class="closure-dialogues" data-list="dialogues"></textarea>
      </label>
      <div class="closure-actions">
        <button data-action="reset">重置位置</button>
        <button data-action="clear-reasoning">清空思考</button>
        <button data-action="close">完成</button>
      </div>`;
  }

  function bindPanel() {
    panel.querySelectorAll("[data-toggle]").forEach((button) => {
      button.addEventListener("click", () => {
        const key = button.dataset.toggle;
        settings[key] = !settings[key];
        if (key === "voice" && settings.voice) {
          loadVoiceManifest();
          ensureAudio();
        }
        applySettings();
        saveSettings();
        syncPanel();
      });
    });
    panel.querySelectorAll("[data-setting]").forEach((input) => {
      input.addEventListener("input", () => {
        const key = input.dataset.setting;
        const value =
          input.type === "range" ? Number(input.value) : input.value;
        settings[key] = value;
        applySettings();
        saveSettings();
      });
      input.addEventListener("change", saveSettings);
    });
    panel.querySelectorAll("[data-list]").forEach((input) => {
      input.addEventListener("change", () => {
        const key = input.dataset.list;
        const values = input.value
          .split("\n")
          .map((line) => line.trim())
          .filter(Boolean);
        settings[key] = values;
        saveSettings();
      });
    });
    panel.addEventListener("click", (event) => {
      const action = event.target?.dataset?.action;
      if (action === "reset") resetPosition();
      if (action === "clear-reasoning") clearReasoning();
      if (action === "close") closePanel();
    });
  }

  function syncPanel() {
    panel.querySelectorAll("[data-toggle]").forEach((button) => {
      const on = !!settings[button.dataset.toggle];
      button.classList.toggle("on", on);
      button.textContent = on ? "开" : "关";
    });
    panel.querySelectorAll("[data-setting]").forEach((input) => {
      input.value = settings[input.dataset.setting];
    });
    panel.querySelectorAll("[data-list]").forEach((input) => {
      const values = Array.isArray(settings[input.dataset.list])
        ? settings[input.dataset.list]
        : DIALOGUES;
      input.value = values.join("\n");
    });
  }

  function applySettings() {
    pet.style.width = `${settings.size}px`;
    pet.style.height = `${Math.round(settings.size * (FRAME_H / FRAME_W) * 100) / 100}px`;
    pet.style.opacity = settings.visible ? String(settings.opacity) : "0";
    pet.style.pointerEvents = settings.visible ? "auto" : "none";
    sprite.style.transform =
      settings.mirror === "always" ? "scaleX(-1)" : "scaleX(1)";
    if (!settings.bubble) hideBubble();
    if (!settings.reasoning) reasoningPanel.classList.remove("visible");
    hardwarePlate.classList.toggle("visible", !!settings.plate);
    reasoningBody.style.fontSize = `${settings.reasoningFontSize}px`;
    document.documentElement.classList.toggle(
      "codex-closure-theme",
      !!settings.theme,
    );
    valleySticker.classList.toggle(
      "visible",
      hostState?.period === "valley",
    );
    positionDecorations();
  }

  function setState(name) {
    if (!ROWS[name]) name = "idle";
    if (name !== currentState) {
      currentState = name;
      frameIndex = 0;
      frameStartedAt = performance.now();
    }
  }

  function animate(now) {
    const clip = ROWS[currentState];
    if (!frameStartedAt) frameStartedAt = now;
    if (now - frameStartedAt >= clip.ms) {
      const elapsedFrames = Math.floor((now - frameStartedAt) / clip.ms);
      frameIndex = (frameIndex + elapsedFrames) % clip.frames;
      frameStartedAt += elapsedFrames * clip.ms;
    }
    sprite.style.backgroundPosition =
      `${(frameIndex / 7) * 100}% ${(clip.row / 10) * 100}%`;
    animationFrame = requestAnimationFrame(animate);
  }

  function placeAt(x, y) {
    const maxX = Math.max(0, innerWidth - pet.offsetWidth);
    const maxY = Math.max(0, innerHeight - pet.offsetHeight);
    settings.x = Math.min(maxX, Math.max(0, x));
    settings.y = Math.min(maxY, Math.max(0, y));
    pet.style.left = `${settings.x}px`;
    pet.style.top = `${settings.y}px`;
    positionDecorations();
  }

  function defaultPosition() {
    placeAt(
      innerWidth - pet.offsetWidth - 28,
      innerHeight - pet.offsetHeight - 54,
    );
  }

  function settle() {
    const strength = Number(settings.snapStrength || 0) / 100;
    if (strength <= 0) {
      savePosition();
      positionDecorations();
      return;
    }
    const margin = Math.max(12, 96 * strength);
    let x = settings.x;
    let y = settings.y;
    if (x < margin) x = 18;
    if (innerWidth - x - pet.offsetWidth < margin) {
      x = innerWidth - pet.offsetWidth - 18;
    }
    if (y < margin) y = 48;
    if (innerHeight - y - pet.offsetHeight < margin) {
      y = innerHeight - pet.offsetHeight - 28;
    }
    pet.style.transition = "left .18s ease, top .18s ease";
    placeAt(x, y);
    setTimeout(() => {
      pet.style.transition = "";
    }, 190);
    savePosition();
  }

  function resetPosition() {
    localStorage.removeItem(POS_KEY);
    defaultPosition();
  }

  function positionDecorations() {
    if (!pet || !bubble) return;
    const r = pet.getBoundingClientRect();
    const scale = Number(settings.bubbleScale || 100) / 100;
    bubble.style.fontSize = `${Math.max(9, 12 * scale)}px`;
    bubble.style.left = `${Math.max(12, Math.min(innerWidth - 300, r.left - 120))}px`;
    const bubbleHeight = bubble.offsetHeight || 70;
    const reasonHeight = reasoningPanel.offsetHeight || 120;

    if (settings.reasoning && reasoningPanel.classList.contains("visible")) {
      const reasonTop = Math.max(12, r.top - reasonHeight - 12);
      reasoningPanel.style.left = `${Math.max(12, Math.min(innerWidth - reasoningPanel.offsetWidth - 12, r.left - reasoningPanel.offsetWidth + r.width))}px`;
      reasoningPanel.style.top = `${reasonTop}px`;
      bubble.style.top = `${Math.max(12, reasonTop - bubbleHeight - 8)}px`;
    } else {
      bubble.style.top = `${Math.max(12, r.top - bubbleHeight - 8)}px`;
    }

    const below = settings.platePosition !== "above";
    hardwarePlate.style.left = `${Math.max(8, r.left + r.width / 2 - 75)}px`;
    hardwarePlate.style.top = below
      ? `${Math.min(innerHeight - 62, r.bottom + 4)}px`
      : `${Math.max(4, r.top - hardwarePlate.offsetHeight - 4)}px`;
    valleySticker.style.left = `${Math.max(8, r.right - 92)}px`;
    valleySticker.style.top = `${Math.max(4, r.top - 4)}px`;
  }

  function setBubble(title, text, meta = "", duration = 5200) {
    if (!settings.bubble) return;
    bubble.querySelector(".closure-bubble-title").textContent = title;
    bubbleBody.textContent = String(text || "").slice(0, 1200);
    bubble.querySelector(".closure-bubble-meta").textContent = meta;
    bubble.classList.add("visible");
    positionDecorations();
    clearTimeout(bubbleTimer);
    bubbleTimer = setTimeout(hideBubble, duration);
  }

  function hideBubble() {
    clearTimeout(bubbleTimer);
    bubble?.classList.remove("visible");
  }

  function setReasoning(text, active = true) {
    reasoningText = String(text || "").slice(-12000);
    reasoningBody.textContent = reasoningText || "等待推理事件…";
    reasoningPanel.classList.toggle(
      "visible",
      !!settings.reasoning && (active || !!reasoningText),
    );
    reasoningPanel.querySelector(".closure-reasoning-head span").textContent =
      active ? "可露希尔正在思考" : "思考记录";
    reasoningBody.scrollTop = reasoningBody.scrollHeight;
    positionDecorations();
    clearTimeout(reasoningTimer);
    if (!active && reasoningText) {
      reasoningTimer = setTimeout(() => {
        reasoningPanel.classList.remove("visible");
      }, 12000);
    }
  }

  function clearReasoning() {
    reasoningText = "";
    reasoningBody.textContent = "等待推理事件…";
    reasoningPanel.classList.remove("visible");
  }

  function toastMessage(text, ms = 2800) {
    toast.textContent = text;
    toast.classList.add("visible");
    clearTimeout(toastMessage.timer);
    toastMessage.timer = setTimeout(() => toast.classList.remove("visible"), ms);
  }

  function openPanel(x, y) {
    panel.style.left = `${Math.min(x || innerWidth - 320, innerWidth - 302)}px`;
    panel.style.top = `${Math.min(y || 90, Math.max(10, innerHeight - 520))}px`;
    panel.classList.add("visible");
    panelOpen = true;
    syncPanel();
  }

  function closePanel() {
    panel.classList.remove("visible");
    panelOpen = false;
  }

  function bindPet() {
    pet.addEventListener("pointerdown", (event) => {
      if (event.button !== 0) return;
      ensureAudio();
      drag = {
        startX: event.clientX,
        startY: event.clientY,
        originX: settings.x,
        originY: settings.y,
        moved: false,
      };
      pet.setPointerCapture(event.pointerId);
    });
    pet.addEventListener("pointermove", (event) => {
      if (!drag) return;
      const dx = event.clientX - drag.startX;
      const dy = event.clientY - drag.startY;
      if (!drag.moved && Math.hypot(dx, dy) >= 3) {
        drag.moved = true;
        pet.classList.add("dragging");
        document.documentElement.classList.add("closure-dragging");
      }
      if (drag.moved) placeAt(drag.originX + dx, drag.originY + dy);
    });
    const finish = () => {
      if (!drag) return;
      const wasDrag = drag.moved;
      drag = null;
      pet.classList.remove("dragging");
      document.documentElement.classList.remove("closure-dragging");
      if (wasDrag) settle();
      else interact();
    };
    pet.addEventListener("pointerup", finish);
    pet.addEventListener("pointercancel", finish);
    pet.addEventListener("contextmenu", (event) => {
      event.preventDefault();
      event.stopPropagation();
      openPanel(event.clientX - 290, event.clientY - 25);
    });
    window.addEventListener("resize", () => {
      placeAt(settings.x, settings.y);
      positionDecorations();
    });
    window.addEventListener("pointermove", (event) => {
      if (drag || panelOpen || settings.mirror === "never") return;
      if (currentState !== "idle" && currentState !== "lookRight" && currentState !== "lookLeft") return;
      const rect = pet.getBoundingClientRect();
      setState(event.clientX < rect.left + rect.width / 2 ? "lookLeft" : "lookRight");
      clearTimeout(bindPet.lookTimer);
      bindPet.lookTimer = setTimeout(() => setState("idle"), 900);
    });
    document.addEventListener("pointerdown", (event) => {
      if (panelOpen && !panel.contains(event.target) && !pet.contains(event.target)) {
        closePanel();
      }
    }, true);
    document.addEventListener("contextmenu", (event) => {
      const rect = pet.getBoundingClientRect();
      const inside =
        event.clientX >= rect.left &&
        event.clientX <= rect.right &&
        event.clientY >= rect.top &&
        event.clientY <= rect.bottom;
      if (!inside) return;
      event.preventDefault();
      event.stopPropagation();
      openPanel(event.clientX - 290, event.clientY - 25);
    }, true);
  }

  async function interact() {
    ensureAudio();
    playSound("click");
    setState("waving");
    setTimeout(() => setState("idle"), 900);
    const configured = Array.isArray(settings.dialogues) && settings.dialogues.length
      ? settings.dialogues
      : DIALOGUES;
    let pool = configured;
    if (settings.voice) {
      const manifest = await loadVoiceManifest();
      const voiced = configured.filter((text) => manifest && manifest[text]);
      if (voiced.length) pool = voiced;
    }
    const text = pool[Math.floor(Math.random() * pool.length)];
    showDialogue(text);
    if (settings.voice) playVoice(text);
  }

  function showDialogue(text) {
    const balance = hostState?.balance;
    const money =
      balance?.ok && Number.isFinite(Number(balance.total))
        ? `${balance.currency === "USD" ? "$" : "¥"}${Number(balance.total).toFixed(2)}`
        : "余额同步中";
    const daily = Number(hostState?.spend?.today);
    const turn = Number(hostState?.spend?.lastTurn);
    const meta = [
      money,
      Number.isFinite(daily) ? `今日 ¥${daily.toFixed(4)}` : "",
      Number.isFinite(turn) && turn > 0 ? `本轮 ¥${turn.toFixed(4)}` : "",
      hostState?.period === "peak"
        ? "峰时"
        : hostState?.period === "valley"
          ? "谷时"
          : "",
    ].filter(Boolean).join(" · ");
    setBubble("可露希尔 / CLOSURE", text, meta);
  }

  async function chooseDialogue() {
    const configured = Array.isArray(settings.dialogues) && settings.dialogues.length
      ? settings.dialogues
      : DIALOGUES;
    let pool = configured;
    if (settings.voice) {
      const manifest = await loadVoiceManifest();
      const voiced = configured.filter((text) => manifest && manifest[text]);
      if (voiced.length) pool = voiced;
    }
    return pool[Math.floor(Math.random() * pool.length)];
  }

  function ensureAudio() {
    if (!audioContext) {
      const Ctor = window.AudioContext || window.webkitAudioContext;
      if (Ctor) audioContext = new Ctor();
    }
    if (audioContext?.state === "suspended") audioContext.resume().catch(() => {});
    if (settings.sound && !soundBuffers) loadSounds();
  }

  function loadSounds() {
    if (!audioContext || soundBuffers) return;
    soundBuffers = {};
    for (const name of ["click", "fail", "coin", "turnfail"]) {
      fetch(`${ASSETS}audio/${name}.ogg`)
        .then((response) => response.arrayBuffer())
        .then((buffer) => audioContext.decodeAudioData(buffer))
        .then((decoded) => {
          soundBuffers[name] = decoded;
        })
        .catch(() => {});
    }
  }

  function playSound(name) {
    if (!settings.sound || !audioContext || !soundBuffers?.[name]) return;
    const source = audioContext.createBufferSource();
    const gain = audioContext.createGain();
    source.buffer = soundBuffers[name];
    gain.gain.value = Number(settings.volume || 0);
    source.connect(gain);
    gain.connect(audioContext.destination);
    source.start();
  }

  async function loadVoiceManifest() {
    if (voiceManifest) return voiceManifest;
    try {
      const response = await fetch(`${ASSETS}voice/manifest.json`);
      voiceManifest = response.ok ? await response.json() : {};
    } catch {
      voiceManifest = {};
    }
    return voiceManifest;
  }

  async function playVoice(text) {
    const manifest = await loadVoiceManifest();
    const entry = manifest[text];
    if (!entry) return;
    const language = settings.voiceLang === "ja" ? "ja" : "zh";
    const file = entry[language];
    if (!file) return;
    try {
      currentAudio?.pause();
      currentAudio = new Audio(`${ASSETS}voice/${file}`);
      currentAudio.volume = Number(settings.voiceVolume || 0);
      await currentAudio.play();
    } catch {}
  }

  function handleAppServerMessage(data) {
    if (!data || typeof data !== "object" || typeof data.method !== "string") return;
    document.documentElement.dataset.closureLastMethod = data.method;
    const params = data.params || {};
    switch (data.method) {
      case "turn/started":
        assistantText = "";
        reasoningText = "";
        setState("running");
        setReasoning("", true);
        break;
      case "item/reasoning/textDelta":
        setState("think");
        setReasoning(reasoningText + String(params.delta || ""), true);
        break;
      case "item/reasoning/summaryTextDelta":
        setState("think");
        setReasoning(reasoningText + String(params.delta || ""), true);
        break;
      case "item/reasoning/summaryPartAdded":
        if (reasoningText && !reasoningText.endsWith("\n")) {
          setReasoning(`${reasoningText}\n\n`, true);
        }
        break;
      case "item/agentMessage/delta":
        assistantText += String(params.delta || "");
        setState("review");
        if (params.delta) {
          setBubble("可露希尔转述 / RESPONSE", params.delta, "", 5000);
        }
        break;
      case "item/agentMessage/completed":
        setState("idle");
        if (params.item?.text) {
          setBubble("可露希尔转述 / RESPONSE", params.item.text, "", 6000);
        }
        break;
      case "item/started":
        if (params.item?.type === "commandExecution") {
          setState("running");
          setBubble("终端任务", params.item.command || "执行命令中…", "", 4500);
        }
        break;
      case "item/completed": {
        const item = params.item || {};
        if (item.type === "reasoning") {
          const text = Array.isArray(item.raw_content)
            ? item.raw_content.join("\n")
            : "";
          if (text) setReasoning(text, false);
          setState("idle");
        } else if (item.type === "commandExecution") {
          const failed = item.status === "failed";
          setState(failed ? "failed" : "idle");
          setBubble(
            failed ? "终端任务失败" : "终端任务完成",
            item.aggregatedOutput || item.command || "",
            item.durationMs ? `${item.durationMs}ms` : "",
          );
          playSound(failed ? "fail" : "click");
        } else if (item.type === "agentMessage") {
          setState("review");
          setTimeout(() => setState("idle"), 1400);
        }
        break;
      }
      case "error":
        setState("failed");
        playSound("fail");
        setBubble("任务中断", data.params?.error?.message || "发生错误", "", 7000);
        break;
      case "thread/tokenUsage/updated":
        refreshStateSoon();
        break;
      case "turn/completed": {
        const status = params.turn?.status;
        if (status === "failed" || status === "interrupted") {
          setState("failed");
          playSound("turnfail");
        } else {
          setState("idle");
        }
        if (reasoningText) setReasoning(reasoningText, false);
        refreshStateSoon();
        break;
      }
    }
  }

  let refreshTimer = 0;
  function refreshStateSoon() {
    clearTimeout(refreshTimer);
    refreshTimer = setTimeout(refreshState, 350);
  }

  async function refreshState() {
    try {
      const response = await fetch(`${API}/state`);
      if (!response.ok) throw new Error(`state ${response.status}`);
      hostState = await response.json();
      if (hostState.settings) {
        const remote = hostState.settings;
        settings = { ...settings, ...remote };
        applySettings();
        syncPanel();
      }
      updateHardware();
      valleySticker.classList.toggle("visible", hostState.period === "valley");
      if (hostState.balance?.ok) {
        if (hostState.balance.low && !lastBalanceWasLow) {
          setState("failed");
          playSound("fail");
          setBubble(
            "余额警告",
            `余额仅剩 ${hostState.balance.currency === "USD" ? "$" : "¥"}${Number(hostState.balance.total).toFixed(2)}`,
            "建议及时充值",
            8000,
          );
          setTimeout(() => setState("idle"), 2800);
        } else if (!hostState.balance.low && lastBalanceWasLow) {
          setState("jumping");
          playSound("coin");
          setBubble("余额恢复", "预算重新充足，继续工作吧，博士。", "", 5000);
          setTimeout(() => setState("idle"), 1300);
        }
        lastBalanceWasLow = !!hostState.balance.low;
      }
      positionDecorations();
    } catch (error) {
      hardwarePlate.classList.remove("visible");
    }
  }

  function updateHardware() {
    const hardware = hostState?.hardware;
    if (!hardware) return;
    hardwarePlate.innerHTML =
      `<div>CLSR//SYS · ${hostState.period === "peak" ? "PEAK" : "VALLEY"}</div>` +
      `<div>CPU ${Number(hardware.cpu).toFixed(1)}%</div>` +
      `<div>MEM ${Number(hardware.memory).toFixed(1)}% · ${hardware.memoryUsedGiB}/${hardware.memoryTotalGiB} GiB</div>`;
    hardwarePlate.classList.toggle("visible", !!settings.plate);
    positionDecorations();
  }

  function startStatePolling() {
    refreshState();
    clearInterval(stateTimer);
    stateTimer = setInterval(
      refreshState,
      document.hidden ? 15000 : 2500,
    );
    clearInterval(idleChatterTimer);
    const idleMinutes = Math.max(0, Number(settings.idleChatterMinutes) || 0);
    if (idleMinutes <= 0) return;
    idleChatterTimer = setInterval(async () => {
      if (currentState !== "idle" || document.hidden) return;
      if (Math.random() > Number(settings.idleChatterChance || 0)) return;
      const text = await chooseDialogue();
      setState("waiting");
      showDialogue(text);
      if (settings.voice) playVoice(text);
      setTimeout(() => setState("idle"), 1800);
    }, idleMinutes * 60000);
  }

  function start() {
    if (document.getElementById("codex-closure-pet")) return;
    if (!document.body || !document.head) {
      setTimeout(start, 100);
      return;
    }
    createStyle();
    createPetDom();
    bindPet();
    bindPanel();
    applySettings();
    if (Number.isFinite(settings.x) && Number.isFinite(settings.y)) {
      placeAt(settings.x, settings.y);
    } else {
      defaultPosition();
    }
    syncPanel();
    animationFrame = requestAnimationFrame(animate);
    startStatePolling();
    loadVoiceManifest();
    window.addEventListener("message", (event) => handleAppServerMessage(event.data));
    document.addEventListener("visibilitychange", () => {
      cancelAnimationFrame(animationFrame);
      if (!document.hidden) animationFrame = requestAnimationFrame(animate);
      startStatePolling();
    });
    setTimeout(() => {
      const period =
        hostState?.period === "peak"
          ? "现在是峰时，博士，预算要省着点哦。"
          : hostState?.period === "valley"
            ? "现在是谷时，适合集中处理任务。"
            : "系统状态同步中…";
      setBubble("CLOSURE / SYSTEM CHECK", period, "CLSR-OS 已接入", 6500);
    }, 1900);
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", start, { once: true });
  } else {
    start();
  }
})();

# Voice Studio 落地页三项更新设计

## 概述

对 `docs/introduce/index.html` 落地页进行三项改进：快速开始步骤重新布局并增加 GitHub 按钮、核心功能卡片放大、技术亮点扩展为 6 张卡片覆盖完整技术栈。

## 改动范围

- `docs/introduce/index.html` — 结构调整与内容更新
- `docs/introduce/style.css` — 样式修改与新样式追加

## 一、快速开始区块改造

### 步骤布局

- **现状**：4 个步骤使用 `display: flex; flex-wrap: wrap`，窄屏自动换行，无固定行列结构。
- **改为**：CSS Grid `grid-template-columns: 1fr 1fr` 两列布局，步骤 1、2 在第一行，步骤 3、4 在第二行。窄屏（<768px）保持单列堆叠。

### 新增 GitHub 按钮

- 在 4 个步骤下方新增一个 **"查看完整文档 →"** 按钮。
- 链接到 `https://github.com/BlackBoxRecorder/voice-studio#readme`。
- 样式：白色半透明边框按钮（`border: 1px solid rgba(255,255,255,0.4)`），hover 时背景加深，与紫色 CTA 背景协调。

## 二、核心功能卡片放大

| 属性 | 现状 | 改为 |
|------|------|------|
| 网格最大宽度 (`--max-width`) | `880px` | `1060px` |
| 卡片内边距 | `20px` | `24px` |
| 卡片标题字号 | `15px` | `16px` |
| 卡片标签字号 | `12px` | `13px` |

图片区域保持 `width: 100%` 自适应，随卡片整体放大自然更清晰。移动端（<768px）保持单列，卡片样式不变。

## 三、技术亮点扩展

- **现状**：3 张卡片（核心模型、实时能力、云端集成），单行 3 列。
- **改为**：6 张卡片，2 行 × 3 列，覆盖完整技术栈：

| 卡片 | 图标 | 标题 | 描述 |
|------|------|------|------|
| 后端框架 | 🐍 | FastAPI + Python | Python 3.13+，异步非阻塞架构，自动生成 Swagger/ReDoc API 文档 |
| 前端技术 | ⚛️ | Preact + TypeScript | 轻量级 SPA，esbuild 构建，组件化架构，类型安全 |
| AI 引擎 | 🧠 | DashScope SDK | Fun-ASR 语音识别、CosyVoice 语音合成，多模型覆盖 |
| 实时通信 | ⚡ | WebSocket 流式 | 双向实时传输，边说边识别，毫秒级延迟 |
| 云服务 | ☁️ | 阿里云 OSS | 对象存储，文件上传/下载，弹性扩展 |
| 工程化 | 🔧 | uv + npm | 双包管理器，pytest 测试，TypeScript 类型检查 |

### HTML 结构变更

- 原 3 个 `.tech-card` 替换为 6 个，保持同样 HTML 结构。
- 删除原有的 3 张卡片内容，不与新卡片重复。

### CSS 变更

- `.tech-grid` 保持 `grid-template-columns: 1fr 1fr 1fr`，无需改动。
- 网格最大宽度从 `720px` 提升到与功能卡片一致的 `--max-width`（1060px），保证视觉对齐。

## 响应式行为

- 移动端（<768px）：所有网格（功能卡片、技术卡片、快速开始步骤）均降为单列。
- 技术亮点 6 卡片在平板宽度（768px–1024px）可能需要 2 列布局，视实际情况决定是否增加中间断点。

## 验证清单

- [ ] 快速开始步骤呈 2×2 网格排列
- [ ] GitHub 按钮正确跳转
- [ ] 功能卡片图片清晰可辨
- [ ] 技术亮点 6 张卡片内容准确
- [ ] 移动端单列布局正常
# 落地页 index.html 内容更新设计

## 概述

对 `docs/introduce/index.html` 落地页进行四处修改：增加 GitHub 链接、修正快速开始步骤、更正模型文案、新增视频演示区域。

## 修改清单

### 1. GitHub 链接（导航栏 + Footer）

**导航栏**：在 `<ul class="navbar-links">` 末尾新增 `<li><a>`，指向 `https://github.com/BlackBoxRecorder/voice-studio#`，使用 GitHub SVG 图标 + 文字 "GitHub"，`target="_blank"` 新窗口打开。

**Footer**：在现有文字行尾追加 `| <a href="https://github.com/BlackBoxRecorder/voice-studio#">GitHub</a>`，样式继承 Footer 现有链接样式。

### 2. 视频演示区（Hero → 核心功能之间）

在 `</header>`（Hero 结束）和 `<!-- ===== 核心功能 ===== -->` 之间插入新 `<section>`：

- section id="demo"，白底 + 浅灰背景 `var(--color-bg-section)`
- 标题："演示视频"，副标题可选（如 "快速了解 Voice Studio 的完整工作流"）
- `<video>` 标签嵌入 `images/video-introduce.mp4`，带 `controls`，最大宽度 720px，居中，圆角卡片包裹（复用 `.feature-card` 的 border-radius/shadow 风格）
- 响应式：移动端视频全宽

共新增约 12 行 HTML 和 15 行 CSS。

### 3. 快速开始步骤修正（3 步 → 4 步）

| 项 | 原内容 | 修正为 |
|---|---|---|
| 副标题 | "三步部署，即刻体验" | "四步部署，即刻体验" |
| 步骤 1 | `1. 配置密钥` → `DASHSCOPE_API_KEY` | `1. 克隆仓库` → `git clone https://github.com/BlackBoxRecorder/voice-studio.git` |
| 步骤 2 | `2. 安装依赖` → `uv sync` | `2. 配置环境变量` → `DASHSCOPE_API_KEY + OSS` |
| 步骤 3 | `3. 启动服务` → `uv run dash-audio` | `3. 安装依赖` → `uv sync & npm install` |
| 步骤 4 | — | `4. 启动服务` → `npm run dev` |

### 4. 模型文案修正

仅 Fun-ASR 和 CosyVoice 两个模型是当前项目实际支持的。

- **技术亮点卡片（第 92-97 行）**：标题 "多模型支持" → **"核心模型"**，内容从 `Qwen3-ASR · Fun-ASR / CosyVoice V1 / V2 / Paraformer-V2` → **`Fun-ASR · CosyVoice`**
- **语音转文字功能卡片标签（第 44 行）**：`"实时识别 · 文件转写 · 多模型支持"` → **`"实时识别 · 文件转写 · Fun-ASR 引擎"`**

## 涉及文件

| 文件 | 修改类型 |
|---|---|
| `docs/introduce/index.html` | HTML 结构 + 文案修改 |
| `docs/introduce/style.css` | 新增视频区样式 |

## 约束

- 保持现有设计语言：白底、紫色 `#4f46e5` 主色调、12px 圆角卡片阴影
- 无需新增外部依赖，纯 HTML/CSS
- 视频文件已存在于 `docs/introduce/images/video-introduce.mp4`

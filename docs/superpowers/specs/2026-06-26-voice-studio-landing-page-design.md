# Voice Studio 功能展示落地页设计

## 概述

为 Voice Studio（DashScope Audio）项目在 `docs/introduce/` 目录下创建一个功能展示落地页。纯静态页面（HTML + CSS），引用 `docs/introduce/images/` 中的产品截图，面向中文受众展示项目四大核心功能和快速上手指引。

## 设计决策

| 决策项 | 选择 |
|--------|------|
| 页面定位 | 综合品牌页 — 功能展示 + 技术亮点 + 快速开始，一页覆盖全貌 |
| 布局方案 | 传统多段式 — 固定顶栏导航 + 各板块自然垂直排列 |
| 配色方案 | 浅色科技风 — 白底为主，浅灰分区，紫蓝渐变点缀 |
| 界面语言 | 中文 |

## 文件结构

```
docs/introduce/
├── index.html          # 落地页主文件
├── style.css           # 样式文件
└── images/             # 产品截图（已有）
    ├── voice1a.png     # ASR 实时识别
    ├── voice1b.png     # ASR 文件识别
    ├── voice2.png      # TTS 文字转语音
    ├── voice3.png      # 声音克隆
    ├── voice4a.png     # 字幕生成 - 上传
    ├── voice4b.png     # 字幕生成 - 预览
    └── voice4c.png     # 字幕生成 - 结果
```

## 页面结构

### 1. 固定导航栏
- 左侧：Logo "Voice Studio"
- 右侧：锚点链接（功能 / 技术 / 开始）
- 样式：白色半透明 + 毛玻璃模糊 + 底部细线

### 2. Hero 首屏
- 背景：浅紫蓝渐变 `linear-gradient(135deg, #eff6ff, #eef2ff, #faf5ff)`
- 标签：小药丸样式 "基于阿里云 DashScope"
- 标题：AI 语音工坊
- 副标题：一句话价值主张描述四大功能
- 居中布局，大标题 + 描述文字

### 3. 核心功能展示
- 章节标题：核心功能 / "四大 AI 语音能力，覆盖全场景需求"
- 2×2 卡片网格（桌面端），移动端单列
- 每张卡片包含：
  - 功能图标 + 标题
  - 一行标签式特性描述
  - 产品截图（引用 images/ 中对应图片）

功能卡片与截图映射：
| 功能 | 截图 |
|------|------|
| 语音转文字 | voice1a.png（主图），可切换 voice1b.png |
| 文字转语音 | voice2.png |
| 声音克隆 | voice3.png |
| 字幕生成 | voice4a.png（主图），可展示 voice4b.png / voice4c.png |

### 4. 技术亮点
- 章节标题：技术亮点 / "驱动四大功能的核心能力"
- 3 列卡片：多模型支持 / 实时能力 / 云端集成
- 每张卡片含图标、标题、简要说明

### 5. 快速开始
- 深紫色 (#4f46e5) 全宽 CTA 区域，白色文字
- 章节标题：快速开始 / "三步部署，即刻体验"
- 3 步卡片横向排列：配置密钥 → 安装依赖 → 启动服务
- 半透明白底卡片承载每步内容

### 6. Footer
- 浅灰背景，居中文字
- 内容：Voice Studio · 基于阿里云 DashScope · MIT License

## 配色规范

| 用途 | 色值 |
|------|------|
| 页面主背景 | `#ffffff` |
| 分区背景（Hero/Footer 外） | `#f8fafc` |
| 卡片背景 | `#ffffff` |
| 卡片边框 | `#e2e8f0` |
| 主文字色 | `#1e293b` |
| 次要文字色 | `#64748b` |
| 辅助文字色 | `#94a3b8` |
| 主强调色（CTA/标签） | `#4f46e5` |
| Hero 渐变起 | `#eff6ff` |
| Hero 渐变中 | `#eef2ff` |
| Hero 渐变止 | `#faf5ff` |
| Footer 背景 | `#f1f5f9` |

## 排版规范

- 字体：系统字体栈 `-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif`
- 页面标题：32px / 800 weight
- 章节标题：20px / 700 weight
- 卡片标题：13-14px / 600 weight
- 正文：12-14px / 400 weight
- 辅助文字：10-11px
- 卡片圆角：8-12px
- 卡片阴影：`0 1px 3px rgba(0,0,0,0.04)`

## 响应式策略

- 桌面端（≥768px）：2×2 功能网格，3 列技术卡片，3 列快速开始步骤
- 移动端（<768px）：全部单列堆叠
- 最大内容宽度：800px，居中
- 截图在卡片内自适应宽度

## 技术约束

- 纯 HTML + CSS，零 JavaScript 依赖
- 所有样式集中在 `style.css`
- 截图使用相对路径 `images/xxx.png`
- 导航锚点使用 `scroll-behavior: smooth` 纯 CSS 平滑滚动
- 毛玻璃效果使用 `backdrop-filter: blur()`

## 截图使用说明

现有 7 张截图的分配：
- **voice1a.png / voice1b.png**：语音转文字功能，展示两种模式（实时/文件），可在卡片内左右并排或默认显示主图
- **voice2.png**：文字转语音功能，展示音色选择和文本输入界面
- **voice3.png**：声音克隆功能，展示音色上传和管理界面
- **voice4a.png / voice4b.png / voice4c.png**：字幕生成功能，分别展示上传、预览、结果三个步骤

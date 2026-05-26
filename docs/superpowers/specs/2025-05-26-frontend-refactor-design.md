# 前端重构设计文档：Preact + TypeScript + esbuild

## 概述

将 Voice Studio 前端从原生 JavaScript (ES Modules) 重构为 Preact + TypeScript + esbuild 架构，以提升代码可维护性、类型安全性和开发体验。后端 API 接口保持不变，重构采用渐进式逐模块迁移策略。

## 动机与目标

### 当前痛点

1. **状态管理混乱**：`state.js` 使用 20+ 个模块级可变变量和裸 setter 函数，状态归属不清晰
2. **手动 DOM 操作**：大量 `innerHTML`、`classList.add/remove/toggle`、`disabled` 等命令式 DOM 操作
3. **生命周期管理分散**：WebSocket 重连、AudioContext、定时器、轮询 interval 的清理逻辑散布在多处
4. **循环依赖**：`transcript.js` 需要动态 `import('./ui.js')` 来绕过循环依赖
5. **模块耦合**：`voice-clone.js` 和 `tts.js` 通过 `setCustomVoices()` 直接耦合
6. **巨型 switch**：`ui.js` 的 `updateUIState()` 包含大量按钮状态切换逻辑
7. **无类型检查**：纯 JS，API 响应格式靠记忆和注释

### 目标

- 组件化架构，职责清晰
- 声明式 UI（状态驱动 DOM）
- Hooks 管理副作用生命周期，自动清理
- TypeScript 提供类型安全
- 单向数据流，消除循环依赖

## 技术选型

| 技术 | 版本 | 用途 | 体积 (gzip) |
|---|---|---|---|
| Preact | ^10.25 | UI 框架 (React 兼容 hooks API) | ~3KB |
| TypeScript | ^5.7 | 类型系统 | 编译时 |
| esbuild | ^0.25 | 构建打包 / watch 模式 | 构建工具 |

### 为什么选择 Preact 而非其他方案

- **vs React**: Preact 3KB，本项目页面不重，React 18 的 ~40KB 过于重量
- **vs Alpine.js**: Alpine.js 在 HTML 属性中写逻辑，复杂交互（WebSocket 状态机、音频可视化）难以维护；与 TypeScript 配合不自然
- **vs htmx**: htmx 适合服务端渲染的 CRUD 应用，本项目有大量客户端状态（录音状态机、实时 WebSocket 通信），htmx 不擅长此场景
- **vs 纯 TypeScript 重构**: 保留手动 DOM 操作不改，治标不治本

## 项目结构

```
voice-studio/
├── static/                          # 静态资源 + 构建产物
│   ├── index.html                   # 入口 HTML（简化，仅保留 Header + 挂载点 + Tailwind CDN）
│   ├── css/custom.css               # 自定义样式（不变）
│   ├── favicon.svg
│   └── dist/                        # esbuild 编译输出
│       ├── app.js
│       └── app.js.map
│
├── frontend/                        # 新增：前端源码
│   ├── src/
│   │   ├── main.tsx                 # Preact 入口 render(<App/>, #app)
│   │   ├── App.tsx                  # 顶层布局：Header + TabBar + TabPanels
│   │   │
│   │   ├── components/              # 通用 UI 组件
│   │   │   ├── TabBar.tsx
│   │   │   ├── Toast.tsx
│   │   │   ├── AudioVisualizer.tsx
│   │   │   ├── FileDropZone.tsx
│   │   │   └── TranscriptPanel.tsx
│   │   │
│   │   ├── features/                # 功能模块（按 Tab 划分）
│   │   │   ├── asr/
│   │   │   │   ├── AsrPage.tsx
│   │   │   │   ├── ModeSelector.tsx
│   │   │   │   ├── ModelSelector.tsx
│   │   │   │   ├── RecordControls.tsx
│   │   │   │   └── TranscriptView.tsx
│   │   │   ├── tts/
│   │   │   │   ├── TtsPage.tsx
│   │   │   │   ├── VoiceSelector.tsx
│   │   │   │   └── TextInput.tsx
│   │   │   ├── voice-clone/
│   │   │   │   ├── VoiceClonePage.tsx
│   │   │   │   ├── EnrollForm.tsx
│   │   │   │   └── VoiceList.tsx
│   │   │   └── subtitle/
│   │   │       ├── SubtitlePage.tsx
│   │   │       ├── AudioUploader.tsx
│   │   │       ├── TextUploader.tsx
│   │   │       └── SubtitlePreview.tsx
│   │   │
│   │   ├── hooks/                   # 自定义 Hooks
│   │   │   ├── useWebSocket.ts
│   │   │   ├── useAudioRecorder.ts
│   │   │   ├── usePolling.ts
│   │   │   ├── useAudioVisualizer.ts
│   │   │   └── useToast.ts
│   │   │
│   │   ├── services/                # API 调用层
│   │   │   ├── api.ts               # 统一 fetch 封装
│   │   │   ├── asr.ts
│   │   │   ├── tts.ts
│   │   │   ├── voice-enroll.ts
│   │   │   ├── subtitle.ts
│   │   │   └── upload.ts
│   │   │
│   │   ├── context/
│   │   │   └── AppContext.tsx        # 全局 Context (Toast, 自定义音色列表)
│   │   │
│   │   ├── config.ts                # 常量配置
│   │   ├── types.ts                 # 所有类型定义
│   │   └── utils.ts                 # 工具函数
│   │
│   ├── tsconfig.json
│   └── build.js                     # esbuild 构建脚本
│
├── package.json
└── (后端代码不变)
```

## 架构设计

### 组件树

```
<App>
  ├── <Toast />                          # 全局提示
  ├── <TabBar activeTab tabs />          # 4 个 Tab 切换
  └── <main>
        {activeTab === 'asr' && <AsrPage />}
        {activeTab === 'tts' && <TtsPage />}
        {activeTab === 'clone' && <VoiceClonePage />}
        {activeTab === 'subtitle' && <SubtitlePage />}
```

### 数据流

```
Service Layer (纯函数)  ←  Hook (useEffect/useState)  →  Component (JSX)
     API calls                   状态 + 生命周期             声明式 DOM
```

单向数据流：Component → Hook → Service → API，无循环依赖。

### 状态管理

不使用全局 `state.js`。每个功能模块通过 hooks 管理自身状态：

- **局部状态**：各 Feature Page 内部的 `useState`/`useReducer`
- **共享状态**：通过 `AppContext` 传递：
  - `customVoices` + `refreshCustomVoices`（TTS 和 Voice Clone 共用）
  - `toast` 方法（全局提示）
  - `activeTab` / `setActiveTab`（Tab 切换）

## 核心 Hook 设计

### useWebSocket

```typescript
function useWebSocket(url: string, options: {
  onMessage: (msg: WebSocketMessage) => void;
  autoReconnect?: boolean;
  reconnectDelay?: number;
}): {
  send: (data: unknown) => void;
  readyState: number;
  isConnected: boolean;
  lastError: Event | null;
  close: () => void;
}
```

- 内部 `useEffect` 管理连接生命周期，组件卸载时自动断开
- 自动重连由 `autoReconnect` 控制
- `close()` 手动关闭不触发重连

### useAudioRecorder

```typescript
function useAudioRecorder(options: {
  mode: 'realtime' | 'fileTranscription';
  ws?: WebSocketHandle;
  onFileReady?: (blob: Blob) => void;
}): {
  start: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  cancel: () => void;
  status: 'idle' | 'recording' | 'paused' | 'stopped';
  elapsedMs: number;
  analyserNode?: AnalyserNode;
  error: string | null;
}
```

- 封装 `getUserMedia`、`AudioContext`、`MediaRecorder`、`ScriptProcessor` 全生命周期
- `elapsedMs` 作为响应式状态，驱动计时器 UI
- `analyserNode` 传给 `AudioVisualizer` 组件

### usePolling

```typescript
function usePolling<T>(
  queryFn: () => Promise<{ status: string; data?: T }>,
  options: {
    interval?: number;
    maxPolls?: number;
    enabled?: boolean;
    onSuccess: (data: T) => void;
    onFailed?: (err: Error) => void;
    onTimeout?: () => void;
  }
): {
  pollCount: number;
  isPolling: boolean;
  cancel: () => void;
  restart: () => void;
}
```

- `enabled=false` 时不启动轮询，组件卸载时自动清理 interval
- 适用于文件转录结果轮询

### useToast

```typescript
function useToast(): {
  show: (message: string, duration?: number) => void;
  message: string | null;
  isVisible: boolean;
}
```

通过 `AppContext` 全局共享，任何组件调用 `const { show } = useToast()` 即可。

### AppContext

```typescript
interface AppContextValue {
  toast: ReturnType<typeof useToast>;
  customVoices: CustomVoice[];
  refreshCustomVoices: () => Promise<void>;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
}
```

## 构建配置

### package.json

```json
{
  "name": "voice-studio-frontend",
  "private": true,
  "scripts": {
    "dev": "node frontend/build.js --watch",
    "build": "node frontend/build.js"
  },
  "devDependencies": {
    "esbuild": "^0.25.0",
    "typescript": "^5.7.0"
  },
  "dependencies": {
    "preact": "^10.25.0"
  }
}
```

### esbuild 配置 (`frontend/build.js`)

- `entryPoints: ['frontend/src/main.tsx']`
- `bundle: true`
- `format: 'esm'`（现代浏览器原生支持 ES Modules）
- `jsx: 'automatic'`, `jsxImportSource: 'preact'`
- `target: ['chrome100', 'firefox100', 'safari16']`
- `sourcemap: true`
- watch 模式：`esbuild.context().watch()`

### TypeScript 配置

- `strict: true`（逐步开启，迁移初期可降为 `false`）
- `jsx: 'react-jsx'`, `jsxImportSource: 'preact'`
- `moduleResolution: 'bundler'`
- `noUnusedLocals: true`, `noUnusedParameters: true`

### 开发工作流

```
终端1: uvicorn app.main:app --reload         # FastAPI
终端2: node frontend/build.js --watch        # esbuild watch
浏览器: http://localhost:8000                # 页面加载 /static/dist/app.js
```

不需要独立的 dev server——FastAPI 本身托管静态文件。

## 分阶段迁移计划

整体策略：**新旧共存、逐模块替换、每步可验证**。

### 阶段 0：基础设施搭建（0.5 天）

**目标**：esbuild 可编译 TSX，不改变运行时行为。

1. 创建 `package.json`，`npm install`
2. 创建 `frontend/build.js`、`tsconfig.json`
3. 创建 `frontend/src/main.tsx`（空壳，仅 `console.log`）
4. `index.html` 同时加载新旧两个脚本
5. 验证：旧功能正常 + 控制台输出 "Preact ready"

### 阶段 1：Service 层 + 类型定义（1.5 天）

**目标**：API 调用和工具函数提取为纯 TypeScript 模块。

- `config.ts` — 从 `config.js` 迁移
- `utils.ts` — 从 `utils.js` 迁移
- `types.ts` — 所有接口定义
- `services/api.ts` — 统一 fetch 封装
- `services/asr.ts`, `tts.ts`, `voice-enroll.ts`, `subtitle.ts`, `upload.ts`

纯函数层，可独立测试，不影响旧代码。

### 阶段 2：核心 Hooks 实现（1.5 天）

**目标**：实现 hooks，但不接入 UI。

- `useWebSocket.ts`, `useAudioRecorder.ts`, `usePolling.ts`, `useToast.ts`, `useAudioVisualizer.ts`
- `context/AppContext.tsx`

用临时测试组件验证 hook 行为，旧功能不受影响。

### 阶段 3：功能模块迁移（3 天）

按复杂度从低到高：

| 顺序 | 模块 | 复杂度 | 原因 |
|---|---|---|---|
| ① | TTS（文字转语音） | ⭐ | 表单+按钮+播放器，无 WebSocket/音频录音 |
| ② | Voice Clone（声音克隆） | ⭐⭐ | 文件上传+列表+试听+删除，无实时通信 |
| ③ | Subtitle（字幕对齐） | ⭐⭐ | 文件上传+API+结果渲染，逻辑独立 |
| ④ | ASR（语音转文字） | ⭐⭐⭐⭐ | WebSocket+录音+可视化+轮询+双模式 |

每个模块迁移步骤：
1. 创建 Page 组件和子组件
2. 组件内部用 hooks 管理状态，调用 service 层 API
3. HTML 中新增挂载点，新旧 UI 并存
4. CSS 切换验证新功能 → 确认无误 → 删除旧代码

### 阶段 4：ASR 功能迁移（2.5 天）

ASR 最复杂，单独规划：

- 实时模式链：`useWebSocket` → `useAudioRecorder(ws)` → `useAudioVisualizer(analyser)` → `TranscriptView`
- 文件转录链：`useAudioRecorder` → `usePolling` → `TranscriptView`
- 去重/合并逻辑从 `transcript.js` 抽为纯函数
- 模式切换时 hooks 自动清理副作用

### 阶段 5：清理收尾（1 天）

1. 删除 `static/js/` 下所有旧 JS 文件
2. 删除 `index.html` 中旧的 `<script>` 标签和 Tab HTML
3. 完整回归测试

**总预估：约 10 天**

## 风险评估

| 风险 | 影响 | 缓解措施 |
|---|---|---|
| 迁移过程中引入功能 bug | 高 | 每阶段可独立验证，新旧 UI 并存可对比 |
| WebSocket/音频 API 在 Preact 中行为差异 | 中 | Hook 封装层与原逻辑 1:1 对齐 |
| TypeScript 编译错误影响开发效率 | 低 | strict 模式逐步开启，初期可放宽 |
| Tailwind CDN 与 Preact 冲突 | 无 | 不存在冲突，Tailwind 是纯 CSS 工具类 |
| 后端接口需要变更 | 无 | Service 层直接调用现有 API，零变更 |

## 验收标准

1. 所有现有功能行为与原版一致（相同的输入产生相同的 API 调用和 UI 显示）
2. 无 console 错误或警告
3. 构建产物 `app.js` 体积合理（预估 < 50KB gzipped）
4. TypeScript 编译零错误（strict 模式）
5. 旧 JS 代码全部移除，无冗余文件
6. `.gitignore` 包含 `node_modules/` 和 `static/dist/`

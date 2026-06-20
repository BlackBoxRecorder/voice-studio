# TTS 音色中英文筛选与试听功能

## 概述

在文字转语音页面的预设音色选择区域增加中/英文语言筛选 radio button，中文模式显示中文音色下拉框，英文模式显示英文音色下拉框。下拉框旁边增加试听按钮，点击播放所选音色的示例音频。

## 范围

- 仅影响「预设音色」模式，自定义音色模式不参与语言筛选
- 音色范围限定 `cosyvoice-v3-flash` 模型的中文和英文音色
- 试听音频存放于 `static/audio/` 目录，文件名与音色 voice ID 一致
- 纯前端改动，无后端 API 变更

## 数据模型

### BasicVoice 类型扩展 (`types.ts`)

```ts
export interface BasicVoice {
  id: string;       // voice 参数，如 "longanyang"
  name: string;     // 展示名，如 "龙安洋 (阳光大男孩)"
  language: "zh" | "en";  // 新增：语言标识
}
```

### 音色配置 (`config.ts`)

按语言分组的独立常量，同时保留 `BASIC_VOICES` 合并数组：

```ts
export const ZH_VOICES: BasicVoice[] = [
  { id: "longanyang", name: "龙安洋 (阳光大男孩)", language: "zh" },
  { id: "longanhuan", name: "龙安欢 (欢脱元气女)", language: "zh" },
  // 后续新增中文音色在此追加
];

export const EN_VOICES: BasicVoice[] = [
  { id: "loongabby", name: "loongabby (美式英文女)", language: "en" },
  { id: "loongandy", name: "loongandy (美式英文男)", language: "en" },
  { id: "loongannie", name: "loongannie (美式英文女)", language: "en" },
  { id: "loongava", name: "loongava (美式英文女)", language: "en" },
  { id: "loongbeth", name: "loongbeth (美式英文女)", language: "en" },
  // 后续新增英文音色在此追加
];

export const BASIC_VOICES: BasicVoice[] = [...ZH_VOICES, ...EN_VOICES];
```

### 试听音频路径约定

音频文件命名规则：`/static/audio/{voiceId}.mp3`

例如：
- 音色 `longanyang` → `/static/audio/longanyang.mp3`
- 音色 `loongabby` → `/static/audio/loongabby.mp3`

> **注意**：用户需确保音频文件名与 voice ID 一致。当前已有 wav 文件需重命名为 `.mp3` 或统一为 `.mp3` 格式。

## 组件设计

### VoiceSelector 变更

**新增 Props**：

```ts
interface VoiceSelectorProps {
  // ... 现有 props 不变
  language: "zh" | "en";              // 新增
  onLanguageChange: (lang: "zh" | "en") => void;  // 新增
}
```

**布局（同一行）**：

```
使用模式: [预设音色 ●] [自定义音色 ○]  |  [中文 ●] [English ○]  |  选择音色: [下拉框 ▼] [▶ 试听]
```

**交互逻辑**：

1. 中/英文 radio 仅在 `mode === "basic"` 时渲染，`mode === "custom"` 时隐藏
2. 音色下拉框过滤规则：
   - basic 模式：按 `language` 过滤 `BASIC_VOICES`
   - custom 模式：忽略 language，显示所有 `customVoices`
3. 切换语言时，自动选中新语言列表的第一个音色（通过 `useEffect` 监听 `language` 变化）
4. 切换 basic/custom 模式时保持现有逻辑：basic 选当前语言第一个音色，custom 选第一个自定义音色
5. 试听按钮始终可见，点击播放 `/static/audio/{selectedVoice}.mp3`
6. 播放中再次点击停止当前播放

**试听按钮实现要点**：

- 使用 `new Audio(url)` API，不依赖页面中的 `<audio>` 元素
- 维护一个 `useRef<HTMLAudioElement | null>` 引用追踪当前播放实例
- 点击时若已有实例在播放则先 `pause()` 再置 `null`，否则创建新实例播放
- 按钮图标使用 play/pause SVG 切换

### TtsPage 变更

新增 `language` 状态：

```ts
const [language, setLanguage] = useState<"zh" | "en">("zh");
```

传递给 `VoiceSelector`，无需额外联动逻辑。合成时 `selectedVoice` 值直接作为 voice 参数传给后端，逻辑不变。

## 涉及文件

| 文件 | 变更说明 |
|---|---|
| `frontend/src/types.ts` | `BasicVoice` 增加 `language` 字段 |
| `frontend/src/config.ts` | 新增 `ZH_VOICES`、`EN_VOICES`，重构 `BASIC_VOICES` |
| `frontend/src/features/tts/VoiceSelector.tsx` | 增加 language prop、radio、试听按钮、过滤与联动逻辑 |
| `frontend/src/features/tts/TtsPage.tsx` | 增加 `language` 状态并传递 |

## 边界与异常处理

- 音色列表为空时，下拉框显示"暂无可用音色"占位
- 试听音频加载失败时静默失败（浏览器内置 audio 元素有默认错误处理），不影响合成功能
- 切换语言时若新列表为空，保持当前 `selectedVoice` 不变

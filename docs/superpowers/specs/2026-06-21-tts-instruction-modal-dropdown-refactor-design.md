# TTS 指令指南模态框 + 下拉框重构 + 自定义音色修复 设计文档

## 概述

对文字转语音（TTS）页面进行三项 UI/UX 改进：
1. 将声音指令的"编写指南"从内联折叠区域改为模态框弹出
2. 替换原生 `<select>` 为自定义扁平风格下拉框（预设和自定义音色统一使用）
3. 修复自定义音色列表刷新和试听功能不可用的问题

## 涉及文件

| 文件 | 操作 | 说明 |
|------|------|------|
| `frontend/src/components/Modal.tsx` | 新建 | 通用模态框组件 |
| `frontend/src/components/Dropdown.tsx` | 新建 | 通用扁平风格下拉框组件 |
| `frontend/src/features/tts/VoiceSelector.tsx` | 修改 | 替换 select 为 Dropdown，修复试听逻辑 |
| `frontend/src/features/tts/TtsPage.tsx` | 修改 | 集成 Modal 指南 + 自定义音色自动刷新 |

## 1. Modal 通用组件

**文件**：`frontend/src/components/Modal.tsx`

### Props

| 属性 | 类型 | 说明 |
|------|------|------|
| `isOpen` | `boolean` | 控制模态框显隐 |
| `onClose` | `() => void` | 关闭回调 |
| `title` | `string`（可选） | 模态框标题 |
| `children` | `ComponentChildren` | 内容插槽 |

### 行为

- `isOpen=true` 时渲染全屏半透明遮罩（`bg-black/50`），居中显示白色圆角卡片
- 卡片右上角有关闭按钮（X SVG 图标）
- 点击遮罩区域触发 `onClose`
- 按 `Escape` 键触发 `onClose`（通过 `useEffect` + `keydown` 监听）
- 内容区域设置 `max-h-[70vh] overflow-y-auto`，内容过长时滚动

### 样式规格

```
遮罩层：fixed inset-0 z-50 flex items-center justify-center bg-black/50
卡片：bg-white rounded-xl shadow-xl max-w-lg w-full mx-4
头部：flex items-center justify-between px-5 pt-5 pb-3 border-b border-gray-100
标题：text-base font-semibold text-gray-800
关闭按钮：w-7 h-7 flex items-center justify-center rounded-full hover:bg-gray-100
内容区：px-5 py-4 overflow-y-auto max-h-[70vh]
```

## 2. Dropdown 通用组件

**文件**：`frontend/src/components/Dropdown.tsx`

### 泛型设计

使用 preact 泛型函数组件，支持任意选项类型。

### Props

| 属性 | 类型 | 说明 |
|------|------|------|
| `options` | `T[]` | 选项数组 |
| `value` | `T \| null` | 当前选中值 |
| `onChange` | `(value: T) => void` | 选中回调 |
| `renderLabel` | `(option: T) => string` | 显示文本提取函数 |
| `getKey` | `(option: T) => string` | 唯一标识提取函数 |
| `placeholder` | `string`（可选） | 未选中时显示，默认 `"请选择"` |
| `disabled` | `boolean`（可选） | 禁用状态 |

### 行为

- 点击触发器展开/收起下拉列表（通过 `useState` 管理 `isOpen`）
- 点击选项后选中并关闭列表
- 使用 `useEffect` + `document.addEventListener('click')` 检测外部点击自动关闭
- 下拉列表绝对定位于触发器下方，`z-40`

### 样式规格（扁平风格）

```
触发器容器：relative inline-block min-w-[200px]
触发器按钮：
  w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white
  flex items-center justify-between gap-2
  focus:border-primary-500 outline-none
  右侧箭头图标（▼）：transition-transform，展开时 rotate-180

下拉列表：
  absolute top-full left-0 mt-1 w-full
  bg-white border border-gray-200 rounded-lg shadow-lg z-40
  max-h-60 overflow-y-auto

选项：
  px-3 py-2 text-sm cursor-pointer hover:bg-gray-50
  当前选中项：bg-primary-50 text-primary-700 font-medium

空状态：
  options.length === 0 时显示禁用的 placeholder 文本
```

## 3. VoiceSelector 改造

**文件**：`frontend/src/features/tts/VoiceSelector.tsx`

### 3.1 Props 不变

接口保持现有定义不变。

### 3.2 用 Dropdown 替换原生 select

原有：

```tsx
<select value={selectedVoice} onChange={...}>
  {mode === "basic"
    ? filteredVoices.map(v => <option key={v.id} value={v.id}>{v.name}</option>)
    : customVoices.map(v => <option key={v.voice_id} value={v.voice_id}>{v.prefix} ({v.voice_id})</option>)
  }
</select>
```

改为：

- **预设模式**：`<Dropdown<BasicVoice>`，`getKey=v.id`，`renderLabel=v.name`
- **自定义模式**：`<Dropdown<CustomVoice>`，`getKey=v.voice_id`，`renderLabel=v.prefix`（**只显示名称，不显示 voice_id**）

选中值转换：Dropdown 的 value 需与 selectedVoice 对应。在预设模式中 selectedVoice 就是 `BasicVoice.id`，在自定义模式中 selectedVoice 就是 `CustomVoice.voice_id`。通过在 onChange 时调用 `onSelectVoice(getKey(option))` 保持外部使用 `string` 不变。

### 3.3 修复试听功能

原 `handlePreview` 始终使用 `/static/audio/${selectedVoice}.mp3`，这对自定义音色无效。

改为分模式处理：

- **预设模式**：保持原有逻辑，播放 `/static/audio/${selectedVoice}.mp3`
- **自定义模式**：从 `customVoices` 中匹配 `selectedVoice`，用 `resource_link` 作为 `Audio.src` 播放。若无 `resource_link` 则跳过（无试听能力）

同时将 `Audio` 实例的生命周期管理统一，避免预设/自定义模式切换时残留前一个 audio 实例。

### 3.4 原 useEffect 自动选择逻辑保留

```
useEffect: 语言或模式切换时自动选第一个可用音色
```

保持不变。

## 4. TtsPage 改造

**文件**：`frontend/src/features/tts/TtsPage.tsx`

### 4.1 状态变更

- 移除 `isGuideExpanded`
- 新增 `isGuideOpen: boolean`（默认 `false`）

### 4.2 自定义音色自动刷新

新增 useEffect：

```ts
useEffect(() => {
  if (voiceMode === "custom") {
    refreshCustomVoices();
  }
}, [voiceMode]);
```

依赖 `refreshCustomVoices` 来自 AppContext，确保每次切换到自定义模式都拉取最新列表。

### 4.3 声音指令区域

标题行改为：

```tsx
<h3 class="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
  声音指令<span class="text-gray-400 font-normal">（可选）</span>
  <button
    onClick={() => setIsGuideOpen(true)}
    class="w-5 h-5 rounded-full border border-gray-300 text-gray-400 hover:text-primary-600 hover:border-primary-300 flex items-center justify-center text-[11px] leading-none transition-colors"
    title="查看编写指南"
  >
    ?
  </button>
</h3>
```

移除原有的可折叠"编写指南"区域（`isGuideExpanded` 相关约 50 行 JSX）。

### 4.4 模态框渲染

在 TtsPage 返回的 JSX 最外层（与页面内容同级）添加：

```tsx
<Modal
  isOpen={isGuideOpen}
  onClose={() => setIsGuideOpen(false)}
  title="声音指令编写指南"
>
  {/* 原有的三段内容：核心原则、描述维度、示例 */}
</Modal>
```

指南内容保持与现有完全一致（核心原则 5 条、描述维度 1 行、示例 5 条）。

## 5. 决策记录

| 决策 | 选择 |
|------|------|
| 编写指南展示形式 | 模态框（方案 A：保留全部现有内容） |
| 自定义音色刷新时机 | 切换到自定义模式时自动刷新（方案 A） |
| 下拉框替换范围 | 预设 + 自定义统一替换 |
| 指南按钮样式 | 小圆形 `?` 问号图标按钮 |
| 组件提取策略 | 提取通用 Modal、Dropdown 到 components/（方案 B） |

## 6. 测试要点

- 预设/自定义模式切换时下拉框正确渲染对应选项
- 预设模式试听播放本地 mp3 文件
- 自定义模式试听播放 resource_link 远程音频
- 自定义模式切换时触发音色列表刷新
- 点击 `?` 按钮弹出模态框，Escape/点击遮罩/点击关闭按钮均可关闭
- 下拉框选项超多时可滚动（max-h-60）
- 下拉框外部点击自动关闭

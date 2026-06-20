# 语音转文字页面移除模型选择器

## 背景

前端 ASR 页面当前提供一个模型选择下拉框，展示多个模型选项（实时模式 2 个、录音后识别模式 3 个）。但后端实际只支持每种模式下一个模型：

- 实时模式：`fun-asr-realtime`
- 录音后识别模式：`fun-asr`

前端展示的 `qwen3-asr-flash-realtime`、`qwen3-asr-flash-filetrans`、`paraformer-v2` 等选项后端均不支持。前后端模型列表不一致，用户选择无效选项会导致调用失败。

## 决策

- 移除前端模型选择器，每种模式使用唯一默认模型
- 后端也不再接收 model 参数，直接硬编码默认值
- 前后端同步清理，保持 API 契约精简

## 涉及文件

| 文件 | 改动 |
|------|------|
| `frontend/src/features/asr/AsrPage.tsx` | 移除 ModelSelector 渲染，用常量替代 model 状态 |
| `frontend/src/features/asr/ModelSelector.tsx` | 删除文件 |
| `frontend/src/config.ts` | 新增默认模型常量；清理 MODEL_DESCRIPTIONS 无效项 |
| `frontend/src/services/asr.ts` | submitTranscription / queryTranscription 移除 model 参数 |
| `app/routers/asr.py` | transcription_submit 移除 model 参数，硬编码 fun-asr |
| `app/routers/ws_asr.py` | WebSocket start 消息忽略 model 字段，硬编码 fun-asr-realtime |

## 前端改动详情

### AsrPage.tsx

1. 移除 `import { ModelSelector } from './ModelSelector'` 和 `import type { RecognitionMode, ... }` 中不再需要的类型
2. 移除 `const [model, setModel] = useState('qwen3-asr-flash-realtime')` 状态声明
3. 新增常量引用：
   ```ts
   import { ASR_DEFAULT_REALTIME_MODEL, ASR_DEFAULT_FILE_MODEL } from '../../config';
   ```
4. `handleModeChange` 移除 `setModel(...)` 调用
5. `onFileReady` 回调中 `submitTranscription(blob, model)` → `submitTranscription(blob)`
6. `onStart` 回调中 `ws.send({ type: 'start', model })` → 根据 mode 使用对应常量
7. `queryTranscription` 调用移除 model 参数
8. JSX 中移除 `<ModelSelector ... />` 行

### config.ts

1. 新增常量：
   ```ts
   export const ASR_DEFAULT_REALTIME_MODEL = 'fun-asr-realtime';
   export const ASR_DEFAULT_FILE_MODEL = 'fun-asr';
   ```
2. `MODEL_DESCRIPTIONS` 移除以下三项（仅保留后端实际支持的）：
   - `qwen3-asr-flash-realtime`
   - `qwen3-asr-flash-filetrans`
   - `paraformer-v2`

### services/asr.ts

1. `submitTranscription` 签名从 `(audioBlob: Blob, model: string)` → `(audioBlob: Blob)`
2. 移除 `formData.append('model', model)`
3. `queryTranscription` 签名从 `(taskId: string, model: string)` → `(taskId: string)`
4. URL 从 `` `${API_ENDPOINTS.TRANSCRIPTION_QUERY}/${taskId}?model=${model}` `` → `` `${API_ENDPOINTS.TRANSCRIPTION_QUERY}/${taskId}` ``

### ModelSelector.tsx

删除整个文件。

## 后端改动详情

### asr.py — transcription_submit

1. 函数签名移除 `model: str = Form("fun-asr")` 参数
2. 函数体内移除 `if model not in FILE_TRANSCRIPTION_MODELS` 校验
3. `task_id = fun_asr.submit_task(data_uri)` 不变（只用 fun_asr）
4. 返回 JSON 中移除 `"model": model` 字段

### asr.py — transcription_query

无需改动。当前实现已不使用 model 参数。

### ws_asr.py

1. `start` 消息处理：不再读取 `message.get("model", ...)` 字段
2. 直接硬编码 `model = "fun-asr-realtime"`
3. 移除 `REALTIME_MODELS.get(model)` 的不存在校验分支（模型始终存在）

## 不做的事

- 左侧面板布局不变（模式选择 → 录音操作 → 音频可视化，三块内容）
- 后端 `MODEL_CONFIG` / `FILE_TRANSCRIPTION_MODELS` 字典保留（仍用于查询采样率、格式等配置参数）
- `/api/models` 端点保留不变（其他页面或功能可能依赖）

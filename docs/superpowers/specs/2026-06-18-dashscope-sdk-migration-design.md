# DashScope Python SDK 统一迁移设计

## 概述

将项目中所有语音功能统一使用 DashScope Python SDK 实现：TTS 统一使用 CosyVoice，ASR 统一使用 Fun-ASR。将分散在各处的语音服务代码提取到 `app/services/dashscope/` 目录，缺失能力补充完整。

## 核心决策

| 决策项 | 结论 |
|--------|------|
| TTS 模型 | 全部使用 CosyVoice 系列 |
| ASR 模型 | 全部使用 Fun-ASR 系列 |
| 实时 ASR | 从原生 WebSocket 迁移到 SDK `Recognition` 类 |
| 文件转写 | 仅保留 Fun-ASR（移除 qwen / paraformer） |
| TTS 封装 | 全部封装：非流式 / 流式 / 双向流式 / HTTP |
| 声音复刻 | 提取到 dashscope 服务层 |

## 目标文件结构

```
app/services/dashscope/
├── __init__.py                # 统一导出、API Key 初始化
├── fun_asr.py                 # 录音文件转写 (Transcription SDK)
├── fun_asr_realtime.py        # 实时语音识别 (Recognition SDK)
├── cosyvoice_tts.py           # HTTP TTS (HttpSpeechSynthesizer SDK)
├── cosyvoice_tts_realtime.py  # WebSocket TTS (SpeechSynthesizer SDK)
└── voice_enroll.py            # 声音复刻 (VoiceEnrollmentService SDK)
```

## 模块详细设计

### 1. `__init__.py` — 统一入口

- 从 `app.config` 读取 `DASHSCOPE_API_KEY`，集中设置 `dashscope.api_key`
- 设置 `dashscope.base_http_api_url` 和 `dashscope.base_websocket_api_url`
- 统一导出所有模块符号

### 2. `fun_asr.py` — 录音文件转写

基于 `dashscope.audio.asr.Transcription`。

**函数：**

- `submit_task(audio_url: str, diarization_enabled: bool = False, speaker_count: int | None = None, language_hints: list[str] | None = None, channel_id: list[int] | None = None, vocabulary_id: str | None = None) -> str`
  提交异步转写任务，返回 task_id。

- `wait_task(task_id: str, max_wait: int = 600) -> str`
  阻塞等待任务完成，返回 transcription_url。

- `fetch_task(task_id: str) -> TranscriptionResponse`
  查询任务状态（不阻塞），返回 SDK 响应对象。

- `download_result(transcription_url: str) -> dict`
  下载并解析转录结果 JSON。

- `transcribe(audio_url: str, **params) -> dict`
  一键转写：提交 → 等待 → 下载，返回完整结果。

**错误处理：** API Key 未配置抛出 RuntimeError；任务提交/等待失败抛出 RuntimeError 并包含状态码和错误信息。

### 3. `fun_asr_realtime.py` — 实时语音识别

基于 `dashscope.audio.asr.Recognition`，替换 `services/dashscope_ws.py` 的原生 WebSocket 实现。

**类 `StreamingRecognizer`：**
- `__init__(model, format, sample_rate, callback, **params)` — 初始化 SDK Recognition 实例
- `start()` — 开始识别
- `send_audio_frame(data: bytes)` — 发送音频帧
- `stop()` — 停止识别并等待完成
- 属性：`last_request_id`、`first_package_delay`、`last_package_delay`

**函数：**
- `transcribe_file(file_path: str, model: str = "fun-asr-realtime", format: str = "wav", sample_rate: int = 16000, **params) -> RecognitionResult`
  非流式识别本地文件。

**注意：** `send_audio_frame` 接受 bytes（不是 base64），与当前前端传输格式不同。`ws_asr.py` Router 需要负责 base64 → bytes 转换。

**与 `ws_asr.py` WebSocket 路由的集成：**

`ws_asr.py` 维护一个 `StreamingRecognizer` 实例的生命周期：
1. 收到 `{"type": "start", "model": "..."}` → 创建 `RecognitionCallback` 子类实例 → 初始化 `StreamingRecognizer` → 调用 `start()`
2. `RecognitionCallback.on_event(result)` 中将识别结果转换为前端期望的 JSON 格式（`transcription_interim` / `transcription_final`），通过 WebSocket 发送
3. 收到 `{"type": "audio", "audio": "<base64>"}` → base64 decode → `recognizer.send_audio_frame(bytes)`
4. 收到 `{"type": "stop"}` → `recognizer.stop()` → 清理

回调映射：
- `on_open` → 发送 `{"type": "connected"}`
- `on_event(result)` → 根据 `is_sentence_end()` 发送 `transcription_final`（含 begin_time/end_time）或 `transcription_interim`
- `on_complete` → 发送 `{"type": "finished"}`
- `on_error` → 发送 `{"type": "error"}`
- `on_close` → 清理资源

### 4. `cosyvoice_tts.py` — HTTP TTS

基于 `dashscope.audio.http_tts.http_speech_synthesizer.HttpSpeechSynthesizer`。

**函数：**
- `synthesize(text: str, voice: str, model: str = "cosyvoice-v3-flash", format: str = "mp3", sample_rate: int = 24000, volume: int = 50, rate: float = 1.0, pitch: float = 1.0, enable_ssml: bool = False, language_hints: list[str] | None = None, **params) -> dict`
  非流式合成，返回 `{audio_url, audio_id, expires_at}`。

- `synthesize_stream(text: str, voice: str, model: str = "cosyvoice-v3-flash", **params) -> Iterator[bytes]`
  流式合成，返回音频数据分片迭代器。最后一个 chunk 带有 `audio_url`，需过滤。

### 5. `cosyvoice_tts_realtime.py` — WebSocket TTS

基于 `dashscope.audio.tts_v2.SpeechSynthesizer`。

**函数：**
- `synthesize(text: str, voice: str, model: str = "cosyvoice-v3-flash", format: AudioFormat = None, volume: int = 50, speech_rate: float = 1.0, pitch_rate: float = 1.0, **params) -> tuple[bytes, str, int]`
  非流式合成，返回 `(audio_data, request_id, first_package_delay)`。

**类 `StreamingSynthesizer`：**
- `__init__(model, voice, callback, format, volume, speech_rate, pitch_rate, **params)`
- `call(text)` — 单向流式，通过回调接收音频
- `streaming_call(text)` — 发送文本片段（双向流式）
- `streaming_complete()` — 结束流式合成
- 属性：`last_request_id`、`first_package_delay`

### 6. `voice_enroll.py` — 声音复刻

基于 `dashscope.audio.tts_v2.VoiceEnrollmentService`。从 `routers/voice_enroll.py` 提取。

**函数：**
- `create_voice(target_model: str, prefix: str, url: str) -> tuple[str, str]` → `(request_id, voice_id)`
- `list_voices(prefix: str | None, page_index: int, page_size: int) -> tuple[str, list]` → `(request_id, voices)`
- `query_voice(voice_id: str) -> tuple[str, dict]` → `(request_id, voice_details)`
- `update_voice(voice_id: str, url: str) -> str` → request_id
- `delete_voice(voice_id: str) -> str` → request_id

## 影响范围：需修改的文件

| 文件 | 操作 |
|------|------|
| `services/dashscope/__init__.py` | 新建 |
| `services/dashscope/fun_asr.py` | 新建 |
| `services/dashscope/fun_asr_realtime.py` | 新建 |
| `services/dashscope/cosyvoice_tts.py` | 新建 |
| `services/dashscope/cosyvoice_tts_realtime.py` | 新建 |
| `services/dashscope/voice_enroll.py` | 新建 |
| `services/dashscope_ws.py` | 删除 |
| `services/file_transcription.py` | 删除 |
| `services/funasr_service.py` | 删除 |
| `services/srt_tts_service.py` | 修改 — 改为调用 `cosyvoice_tts_realtime` |
| `routers/asr.py` | 修改 — 调用 `fun_asr`，`/api/models` 返回列表仅保留 fun-asr 系列，移除 qwen/paraformer 条目 |
| `routers/tts.py` | 修改 — 调用 `cosyvoice_tts_realtime` |
| `routers/ws_asr.py` | 修改 — 调用 `fun_asr_realtime`，处理 base64→bytes 转换 |
| `routers/voice_enroll.py` | 修改 — 调用 `voice_enroll` 服务层 |
| `routers/subtitle.py` | 修改 — 适配新 `fun_asr` 接口 |
| `config.py` | 修改 — 移除 qwen/paraformer 配置，精简 MODEL_CONFIG |

## 关键技术细节

### SDK 初始化

在 `__init__.py` 中集中初始化：

```python
import dashscope
from app.config import DASHSCOPE_API_KEY, DASHSCOPE_API_BASE

dashscope.api_key = DASHSCOPE_API_KEY
dashscope.base_http_api_url = DASHSCOPE_API_BASE
dashscope.base_websocket_api_url = "wss://dashscope.aliyuncs.com/api-ws/v1/inference"
```

### 实时 ASR 音频格式桥接

当前前端通过 WebSocket 发送 base64 编码的 PCM 音频。SDK `Recognition.send_audio_frame()` 接受原生 bytes。桥接逻辑放在 `ws_asr.py` Router 中：

```
前端 → (base64 JSON) → ws_asr.py → (base64 decode → bytes) → StreamingRecognizer.send_audio_frame()
```

### 服务层不持有状态

除 `StreamingRecognizer` 和 `StreamingSynthesizer` 类（它们需要维护 WebSocket 连接状态）外，其余服务函数均为纯函数，每次调用独立。这符合 FastAPI 的请求生命周期模型。

### 错误处理统一

所有服务层函数在 API Key 未配置时抛出 `RuntimeError("未配置 DASHSCOPE_API_KEY")`。SDK 调用失败时抛出 `RuntimeError` 并附带详细上下文（状态码、task_id、错误消息）。

### `config.py` 变更细节

- `MODEL_CONFIG`：移除 `qwen3-asr-flash-realtime`，仅保留 `fun-asr-realtime`
- `FILE_TRANSCRIPTION_MODELS`：移除 `qwen3-asr-flash-filetrans` 和 `paraformer-v2`，仅保留 `fun-asr`

### `/api/models` 端点更新

`routers/asr.py` 的 `get_models()` 需同步更新：
- `realtime` 列表中移除 Qwen ASR group，仅保留 Fun-ASR group
- `fileTranscription` 列表中移除 千问录音文件识别 和 Paraformer group，仅保留 Fun-ASR group

## 不变更范围

- 前端代码：不修改
- SRT 解析器（`srt_parser.py`）：不修改
- SRT 生成器（`srt_generator.py`）：不修改（已使用 Fun-ASR 结果）
- OSS 服务（`oss_service.py`）：不修改
- 其他非语音相关路由：不修改

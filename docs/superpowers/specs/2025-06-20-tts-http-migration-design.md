# TTS 合成路由迁移至 HTTP 方式

## 概述

将 `tts.py` 中 `basic_synthesis` 和 `custom_voice_synthesis` 两个路由的 TTS 调用，从 WebSocket（`cosyvoice_tts_realtime`）切换为 HTTP（`cosyvoice_tts.synthesize()`）。SRT 字幕合成保持 WebSocket 方式不变。

## 决策记录

| 决策点 | 选择 |
|--------|------|
| 音频 URL 处理方式 | 直接返回远程 URL，不下载存本地 |
| API 响应格式 | 完全对齐新格式 `{ audio_url, audio_id, expires_at }` |
| SRT 字幕合成 | 保持 WebSocket 方式不变 |

## 改动范围

### 后端: `app/routers/tts.py`

**`/api/tts/basic-synthesis/`**:
- 移除 `cosyvoice_tts_realtime` 依赖，改为 `from app.services.dashscope import cosyvoice_tts`
- 调用 `cosyvoice_tts.synthesize(text, voice, model)` 替代 `tts_realtime.synthesize(...)`
- 删除本地文件写入逻辑（`uuid`、`FILES_DIR`、`open()` 写入、`TTS_BASIC_OUTPUT_PREFIX`）
- 响应体从 `{ request_id, output_file, first_package_delay }` 改为 `{ audio_url, audio_id, expires_at }`

**`/api/tts/custom-voice-synthesis/`**:
- 同上，调用 `cosyvoice_tts.synthesize(text=request.text, voice=request.voice_id, model=request.target_model)`
- 删除本地文件写入逻辑（`TTS_CUSTOM_OUTPUT_PREFIX`）
- 响应体同样改为 `{ audio_url, audio_id, expires_at }`

**需移除的 import**:
- `uuid`（不再需要生成文件名）
- `FILES_DIR`、`TTS_BASIC_OUTPUT_PREFIX`、`TTS_CUSTOM_OUTPUT_PREFIX`（不再需要本地文件存储）
- `cosyvoice_tts_realtime`（改为 `cosyvoice_tts`）
- `HTTPException`（不再需要 500 错误判断，`synthesize()` 内部已有错误处理）

### 前端: `frontend/src/types.ts`

`TtsSynthesisResult` 接口字段改为：
```typescript
export interface TtsSynthesisResult {
  audio_url: string;
  audio_id: string;
  expires_at: number;
}
```

### 前端: `frontend/src/features/tts/TtsPage.tsx`

- 第 46 行: `result.output_file` → `result.audio_url`

### 不做改动的文件

- `cosyvoice_tts.py`: `synthesize()` 已就绪
- `srt_tts_service.py`: 继续使用 WebSocket 方式
- `models.py`: 请求模型不变，仅响应格式变化（路由中直接构造 dict 返回，不依赖 Pydantic 响应模型）
- `config.py`: 无需修改
- `frontend/src/services/tts.ts`: 无需修改（泛型调用，类型由 `types.ts` 驱动）
- `frontend/src/config.ts`: 无需修改

## 风险与回滚

- `cosyvoice_tts.py` 的 HttpSpeechSynthesizer 依赖 dashscope SDK >= 1.25.17，若 SDK 版本不足会抛出明确的 RuntimeError 提示升级
- 远程音频 URL 有过期时间（`expires_at`），前端播放需在过期前完成；下载功能同理
- 如需回滚，git revert 即可恢复 WebSocket 方式

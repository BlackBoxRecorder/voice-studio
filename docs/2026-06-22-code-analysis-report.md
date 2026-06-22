# 代码分析报告

> 分析时间：2026-06-22
> 范围：全栈（后端路由/服务层 + 前端页面/hooks/服务层）

---

## 一、严重级别：Critical（会导致生产事故）

### 1. 字幕对齐路由 `subtitle_align` 在 async def 中执行阻塞操作，卡死事件循环

**文件：** `app/routers/subtitle.py` L27-L163

该路由声明为 `async def`，但内部连续调用了多个**同步阻塞函数**：

- `upload_to_oss()` — 同步 OSS 上传
- `fun_asr.submit_task()` — 同步 SDK 调用
- `fun_asr.wait_task()` — **阻塞轮询等待，最长 10 分钟**
- `fun_asr.download_result()` — 同步 urllib 下载

FastAPI 对 `async def` 路由直接在主事件循环线程上执行。这意味着当任何一个用户请求字幕对齐时，**整个服务器的事件循环被阻塞**，所有其他用户的 HTTP 请求和 WebSocket 消息都无法处理，直到该请求完成。

**修复方向：** 要么改为 `def subtitle_align()`（让 FastAPI 放入线程池），要么将阻塞调用包装为 `asyncio.to_thread()` / `run_in_executor()`。

---

### 2. 声音克隆轮询 `poll_voice_status` 长时间占用连接

**文件：** `app/routers/voice_enroll.py` L87-L150

该路由为 `async def`，但在循环中执行 `await asyncio.sleep(5)` 最多 20 次，即**单个 HTTP 连接最长保持 100 秒**。问题：

- Nginx/CDN 等反向代理的默认超时通常为 60s，连接会被中间层切断
- 浏览器的 fetch 请求也可能超时
- 前端没有使用 `usePolling` hook，而是直接调用这个长轮询 API，一旦超时无法优雅降级

---

### 3. `fun_asr.download_result()` 无超时设置

**文件：** `app/services/dashscope/fun_asr.py` L167-L182

```python
response = urllib_request.urlopen(transcription_url)
```

使用 `urllib.request.urlopen` 且没有设置 `timeout` 参数。如果目标服务器响应缓慢或不响应，该调用会无限阻塞。在 `subtitle_align`（async 路由）中被调用时，直接卡死事件循环。

---

## 二、严重级别：High（功能异常或数据不一致）

### 4. ASR 文件转写使用 data URI 提交，Fun-ASR API 可能不支持

**文件：** `app/routers/asr.py` L50-L57

```python
base64_audio = base64.b64encode(audio_data).decode("utf-8")
data_uri = f"data:{mime_type};base64,{base64_audio}"
task_id = fun_asr.submit_task(data_uri)
```

注释中写了"需要公网 URL，此处先用 base64 data URI"。Fun-ASR 的 `Transcription.async_call(file_urls=...)` 期望的是**公网可访问的 URL**，data URI 大概率不被支持。这会导致提交失败或静默失败。正确做法是像 `subtitle_align` 那样先上传到 OSS。

---

### 5. ASR 文件上传未做格式校验

**文件：** `app/routers/asr.py` L18-L64

`transcription_submit` 路由没有检查上传文件的扩展名和大小，与 `subtitle_align` 和 `upload_file` 的校验逻辑不一致。用户可以上传任意类型/大小的文件。

---

### 6. TTS 文本合成失败时未清除旧音频

**文件：** `frontend/src/features/tts/TtsPage.tsx` L44-L78

`handleTextSynthesize` 在合成开始时**没有清除 `audioSrc`**。如果用户先成功合成了一段音频，然后再次点击合成但第二次失败，页面上仍然显示旧的音频播放器和下载按钮，用户可能误以为新合成成功了。相比之下，`handleSrtSynthesize` 正确地在开始时设置了 `setAudioSrc(null)`。

---

### 7. 字幕页面切换音频时不重置结果

**文件：** `frontend/src/features/subtitle/SubtitlePage.tsx` L25-L27

`handleAudioSelected` 仅更新 `audioFileRef.current`，不清除 `srtContent`、`plainText`、`statusText`。用户选了新音频后，页面上仍然展示旧音频生成的字幕结果，容易混淆。

---

### 8. OSS 上传的文件永不清理

**文件：** `app/services/oss_service.py` L27-L35

每次调用 `upload_to_oss` 都创建新文件，签名的 URL 1 小时后过期，但 OSS 上的文件本身永远不会被删除。长期运行会导致 OSS 存储成本持续增长。同样，ASR 上传到 `uploads/` 目录的文件也没有清理机制。

---

### 9. DashScope SDK 全局配置并发竞态

**文件：** `app/services/dashscope/__init__.py` L16-L18 以及各子模块的 `_init_sdk()`

多个模块都在运行时修改 `dashscope.api_key`、`dashscope.base_http_api_url`、`dashscope.base_websocket_api_url` 这些**模块级全局变量**。FastAPI 线程池中的多个线程同时调用 `_init_sdk()` 时，存在数据竞态。虽然目前所有调用使用相同的值，但如果未来支持多租户/多 key，就会出问题。

---

## 三、严重级别：Medium（潜在的功能缺陷）

### 10. 前端 WebSocket 连接在 ASR 页面挂载时自动建立，且不随 Tab 切换释放

**文件：** `frontend/src/hooks/useWebSocket.ts` L78-L92, `frontend/src/features/asr/AsrPage.tsx` L177

`useWebSocket` 在组件 mount 时立即连接 WebSocket。由于 App.tsx 使用条件渲染 (`{activeTab === "asr" && <AsrPage />}`)，每次切换到 ASR Tab 都会：

- 重新 mount AsrPage → 建立新的 WebSocket 连接
- 离开 ASR Tab 时 unmount → 关闭连接

这意味着频繁切换 Tab 会反复建立/断开 WebSocket 连接，浪费服务端资源。同时，`autoReconnect=true` 且没有最大重连次数限制，如果服务端不可用，会无限重连。

---

### 11. 录音开始时 polling 状态未重置

**文件：** `frontend/src/features/asr/AsrPage.tsx` L209-L223

`onStart` 回调中清空了 `transcriptData` 和 `interimText`，但没有重置 `pollingEnabled` 和 `pollingTaskId`。如果用户之前在文件转写模式下有一次未完成的轮询任务，切换到实时模式再开始录音时，旧的轮询可能仍然在后台运行。

---

### 12. usePolling 的 off-by-one 错误

**文件：** `frontend/src/hooks/usePolling.ts` L64-L68

```typescript
if (pollCountRef.current > maxPolls) {
```

实际执行了 `maxPolls + 1` 次轮询才触发超时。应该用 `>=`。

---

### 13. SRT 合成在大量片段时可能超时

**文件：** `app/services/srt_tts_service.py` L54-L86

SRT TTS 合成是**串行逐段调用** TTS API。如果 SRT 有 100 个片段，每个片段合成耗时 2-3 秒，总耗时将达到 200-300 秒。这是一个 `async def` 路由中的同步阻塞操作（与问题 1 同类），且前端 fetch 请求可能在此之前超时。

---

### 14. 前端 `apiPostForm` 错误字段解析不完整

**文件：** `frontend/src/services/api.ts` L51-L68

后端某些接口（如 `srt_synthesis`、`subtitle_align`）返回的错误使用 `error` 字段而非 `detail` 字段。`apiPostForm` 中虽然尝试读取 `errData.error`，但 `ApiError` 的 `detail` 属性只存储了 `errData.detail`，丢失了 `errData.error` 的信息。

---

### 15. `normalizePunctuation` 函数被注释为空操作

**文件：** `frontend/src/utils.ts` L83-L102

整个标点归一化逻辑被注释掉了，函数直接 `return text`。但 `appendTranscript` 和 `handleFileTranscriptionResult` 中仍在调用它。如果未来需要恢复标点处理，这段注释代码容易被遗忘。

---

### 16. WebSocket ASR 回调中 `on_close` 不通知前端

**文件：** `app/routers/ws_asr.py` L48-L49

```python
def on_close(self) -> None:
    logger.info("[WS ASR] 识别连接已关闭")
```

当 DashScope SDK 的识别连接意外关闭时（非客户端主动断开），没有向前端 WebSocket 发送任何消息。前端会认为识别仍在进行中，用户看到的状态不会更新。

---

## 四、严重级别：Low（代码质量 / 维护性问题）

### 17. `formatDuration` 和 `formatTime` 是完全重复的函数

**文件：** `frontend/src/utils.ts` L17-L31

两个函数逻辑完全相同，应合并为一个。

---

### 18. TTS 页面中 `text` 没有长度限制

前端 `TtsPage.tsx` 和后端 `app/models.py` 的 `BasicSynthesisRequest` 都没有对 `text` 字段做最大长度校验。DashScope CosyVoice API 限制文本不超过 20000 字符，超长文本会在 API 层才报错，用户体验不佳。

---

### 19. `asr.py` 中 import 语句位于函数体内部

**文件：** `app/routers/asr.py` L35-L51

`os`、`uuid`、`base64`、`httpx` 的 import 都写在函数体内部。虽然功能不受影响，但不符合 Python 编码规范（PEP 8），且每次请求都会执行 import 语句。

---

### 20. 录音器 `pause` 中非空断言可能失败

**文件：** `frontend/src/hooks/useAudioRecorder.ts` L163

```typescript
sourceRef.current?.disconnect(processorRef.current!);
```

使用了 `!` 非空断言。如果在 realtime 模式下 `processorRef.current` 因某种原因为 null（如初始化失败），会抛出运行时错误。

---

### 21. `upload_file` 路由的 ALLOWED_AUDIO_EXTENSIONS 输出无序

**文件：** `app/routers/upload.py` L35

`ALLOWED_AUDIO_EXTENSIONS` 是 `set` 类型，`', '.join(ALLOWED_AUDIO_EXTENSIONS)` 的输出顺序不确定，每次返回的错误消息中格式可能不同。

---

## 五、前后端接口数据模型对照

| 接口 | 前端发送 | 后端期望 | 问题 |
|------|---------|---------|------|
| `POST /api/transcription/submit` | FormData (audio: Blob) | UploadFile | 缺少文件名校验和格式校验 |
| `GET /api/transcription/query/{id}` | - | - | 前端轮询检查 `status === 'SUCCEEDED'`，但后端返回的 status 来自 SDK，可能是 `RUNNING`/`PENDING` 等中间态，不会触发失败或成功 |
| `POST /api/subtitle/align` | FormData (audio, text_lines, diarization, ...) | UploadFile + Form fields | `diarization` 前端仅在有值时发送 "true"，后端默认为 False，逻辑正确 |
| `POST /api/tts/basic-synthesis/` | JSON {text, voice, rate} | BasicSynthesisRequest | rate 后端有 ge=0.5/le=2.0 校验，前端 slider 也限制了范围，匹配 |
| `POST /api/tts/custom-voice-synthesis/` | JSON {text, voice_id, instruction?} | CustomVoiceSynthesisRequest | instruction 后端 max_length=100 是 Pydantic 字符校验，同时路由又用 weighted_char_count 做了加权校验（上限也是100），两层校验逻辑重复且可能冲突 |
| `POST /api/tts/srt-synthesis/` | FormData (srt_file, voice_id, voice_type, rate) | UploadFile + Form | 后端 async def 中执行同步阻塞操作（同问题 1） |

---

## 六、总结与优先修复建议

按优先级排序：

1. **将 `subtitle_align`、`srt_synthesis` 改为 `def` 或使用 `run_in_executor`**，解除事件循环阻塞
2. **修复 ASR 文件转写的 data URI 问题**，改为先上传 OSS 再提交
3. **为 `fun_asr.download_result()` 添加超时参数**
4. **重构 `poll_voice_status`**，改为前端轮询模式或缩短后端等待时间
5. **前端各页面的状态重置逻辑补全**（TTS 合成失败清除旧音频、Subtitle 切换音频清除旧结果、ASR 录音开始清除旧轮询）
6. **添加 OSS 和 uploads 目录的文件清理机制**（可基于定时任务或 TTL）
7. **WebSocket 连接管理优化**（避免 Tab 切换时反复建连、添加最大重连次数）

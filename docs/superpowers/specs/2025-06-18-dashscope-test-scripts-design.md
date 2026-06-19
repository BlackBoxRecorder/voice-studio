# DashScope 服务层集成测试脚本设计

## 概述

为 `app/services/dashscope/` 下的 5 个服务模块编写独立可运行的集成测试脚本，通过真实 API 调用验证各模块功能正确性。

## 设计决策

| 决策项 | 选择 |
|--------|------|
| 测试类型 | 集成测试（真实 API 调用） |
| 测试框架 | 无框架，独立 Python 脚本，`python tests/test_xxx.py` 直接运行 |
| 测试数据 | 硬编码在脚本顶部的常量块，用户手动填写音频 URL 等参数 |
| Python 环境 | 项目 `.venv` 虚拟环境 |

## 文件结构

```
tests/
├── test_fun_asr.py              # Fun-ASR 录音文件转写
├── test_fun_asr_realtime.py     # Fun-ASR 实时语音识别
├── test_cosyvoice_tts.py        # CosyVoice HTTP TTS
├── test_cosyvoice_tts_realtime.py  # CosyVoice WebSocket TTS
└── test_voice_enroll.py         # 声音复刻
```

每个脚本独立可运行，不相互依赖。

## 公共约定

1. **可编辑参数**：脚本顶部定义 `TEST_*` 常量，用户按需替换
2. **运行方式**：`cd` 到项目根目录，`python tests/test_xxx.py`
3. **环境要求**：`.env` 中已配置 `DASHSCOPE_API_KEY`
4. **错误处理**：调用失败打印错误但不中断，继续执行后续测试
5. **输出格式**：`===== 节标题 =====` 分隔各测试节，关键结果用 `>>>` 标记

## 各模块测试内容

### 1. test_fun_asr.py — 录音文件转写

测试 Fun-ASR 异步转写的完整生命周期。

**可编辑参数：**
- `TEST_AUDIO_URL` — 公网可访问的音频文件 URL

**测试项：**
1. `submit_task()` — 提交转写任务，返回 task_id
2. `fetch_task()` — 查询任务状态（非阻塞）
3. `wait_task()` — 阻塞等待，获取 transcription_url
4. `download_result()` — 下载完整转写结果 JSON
5. `transcribe()` — 一键转写（submit + wait + download）

### 2. test_fun_asr_realtime.py — 实时语音识别

测试基于 WebSocket 的实时 ASR 功能。

**可编辑参数：**
- `TEST_AUDIO_FILE_PATH` — 本地音频文件路径（WAV, 16kHz 单声道）

**测试项：**
1. `transcribe_file()` — 非流式识别本地文件
2. `StreamingRecognizer` — 流式识别（通过自定义 Callback 收集结果）

### 3. test_cosyvoice_tts.py — HTTP TTS

测试基于 HTTP 的语音合成。

**可编辑参数：**
- `TEST_TEXT` — 待合成文本
- `TEST_VOICE` — 音色 ID
- `TEST_MODEL` — 模型名称

**测试项：**
1. `synthesize()` — 非流式合成，验证返回 audio_url
2. `synthesize_stream()` — 流式合成，统计音频字节数

### 4. test_cosyvoice_tts_realtime.py — WebSocket TTS

测试基于 WebSocket 的语音合成。

**可编辑参数：**
- `TEST_TEXT` — 待合成文本
- `TEST_VOICE` — 音色 ID
- `TEST_MODEL` — 模型名称

**测试项：**
1. `synthesize()` — 非流式合成，保存音频到 `tests/output_ws_tts.mp3`
2. `StreamingSynthesizer` — 单向流式合成（通过自定义 ResultCallback 收集数据）

### 5. test_voice_enroll.py — 声音复刻

测试音色管理 CRUD 操作。

**可编辑参数：**
- `TEST_AUDIO_URL` — 参考音频的公网 URL
- `TEST_VOICE_PREFIX` — 音色名称前缀
- `TEST_TARGET_MODEL` — 目标模型

**测试项：**
1. `list_voices()` — 列出已有音色
2. `create_voice()` — 创建新音色
3. `query_voice()` — 查询音色详情
4. `delete_voice()` — 删除测试音色（清理）

## 错误处理策略

- 所有 API 调用包裹在 try/except 中
- 前置步骤失败时，后续依赖步骤自动跳过（如 create_voice 失败则跳过 query/delete）
- 异常信息输出到 stderr，不阻塞脚本执行

## 不包含的内容

- 不引入 pytest 或任何测试框架依赖
- 不做 Mock，全部走真实 API
- 不做 CI 集成配置

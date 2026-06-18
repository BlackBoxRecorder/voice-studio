# Fun-ASR 字幕对齐迁移设计

## 概述

移除项目中所有 302.AI 相关代码，将字幕对齐功能从"302.AI 强制对齐 API"切换为基于 DashScope Fun-ASR 的异步转写方案。保留用户文本行匹配分段能力，新增可选的说话人分离和后处理功能。

## 决策记录

| 决策点 | 选择 |
|--------|------|
| 文本匹配策略 | 保留参考文本上传，用 ASR 结果做字符级子串匹配分段 |
| 说话人分离 | 前端可选项开关，默认关闭 |
| 架构耦合 | 独立字幕路由 `/api/subtitle/align`，不复用 ASR 文件转写基础设施 |

## 后端变更

### 1. 配置清理 (`app/config.py`)

移除以下内容：
- `ALIGNMENT_API_KEY`（`API_KEY_302AI` 环境变量）
- `ALIGNMENT_API_BASE`
- `ALIGNMENT_MODEL`
- `ALIGNMENT_VAD_MODEL`
- `ALIGNMENT_ALIGN_MODEL`

新增（视需要）：
- Fun-ASR 轮询参数（最大尝试次数、轮询间隔）

### 2. 新增服务 (`app/services/funasr_service.py`)

封装 Fun-ASR 异步转写的完整生命周期：

```
submit_transcription(audio_url: str, diarization: bool) -> task_id
  - 使用 dashscope SDK 的 Transcription.async_call
  - 参数: model="fun-asr", language_hints=["zh","en"]
  - 返回 task_id

wait_transcription(task_id: str) -> transcription_url
  - 使用 Transcription.wait 等待任务完成
  - 返回 transcription_url

fetch_result(transcription_url: str) -> dict
  - 从 URL 下载转写结果 JSON
  - 返回完整结果（含 transcripts[].sentences[]）
```

### 3. 重写 SRT 生成服务 (`app/services/srt_generator.py`)

保持同名文件，重写内容。核心函数：

```
generate_srt_from_funasr(
    result: dict,           # Fun-ASR JSON 结果
    text_lines: list[str],  # 用户参考文本行（可选）
    diarization: bool,      # 是否启用说话人分离
) -> (srt_content: str, segments: list[dict])

内部流程：
  1. 从 Fun-ASR 结果提取 sentences[] → 含 begin_time/end_time/text/speaker_id
  2. 如果有 text_lines → 调用 segment_by_lines(text_lines, sentences)
     做字符级归一化子串匹配，回退到按间隔分组
  3. 如果没有 text_lines → 直接用 sentences 生成分段
  4. 生成 SRT（speaker_id 渲染为 [说话人N] 前缀）
  5. 如果 diarization → 参考 merge_srt.py 逻辑：
     - 合并同一说话人连续行
     - 可选替换说话人名称
```

保留 `_words_to_segments` 降级逻辑（按 500ms 间隔分组），保留 `segment_by_lines` 字符级匹配逻辑（原 `alignment_service.py` 中的实现）。

### 4. 重写字幕路由 (`app/routers/subtitle.py`)

保留 `/api/subtitle/align` 端点，修改请求参数和内部逻辑：

**请求参数：**
| 参数 | 类型 | 必需 | 说明 |
|------|------|------|------|
| audio | UploadFile | 是 | 音频文件（.mp3/.wav/.m4a/.ogg/.aac/.flac/.webm） |
| text_lines | str (Form) | 否 | 参考文本行，多行 `\n` 分隔 |
| diarization | bool (Form) | 否 | 说话人分离开关，默认 false |
| speaker_first | str (Form) | 否 | 说话人 1 名称 |
| speaker_second | str (Form) | 否 | 说话人 2 名称 |

**内部流程：**
1. 校验音频文件格式（`ALLOWED_AUDIO_EXTENSIONS`，移除旧的 `.mp3` 限制）
2. 校验文件大小（`MAX_UPLOAD_SIZE`）
3. 将音频上传至 OSS 获取公网 URL
4. 提交 Fun-ASR 转写任务
5. 轮询等待转写完成
6. 下载转写结果 JSON
7. 调用 `generate_srt_from_funasr()` 生成 SRT
8. 返回 SRT 内容和分段信息

### 5. 启动入口清理 (`app/main.py`)

- 移除 `ALIGNMENT_API_KEY` 导入
- 移除启动时的 `API_KEY_302AI` 检查日志块

### 6. 删除文件

- `app/services/alignment_service.py` — 整个文件

### 7. 环境变量清理

`.env` 和 `.env.example` 中移除 `API_KEY_302AI` 相关行。

## 前端变更

### 1. 字幕页面 (`SubtitlePage.tsx`)

保持整体布局（AudioUploader + 操作区 + SubtitlePreview），更新数据流：

- 新增状态：`diarization` (bool), `speakerFirst` (str), `speakerSecond` (str)
- `handleAlign` 中传递新参数
- 状态文本更新为 Fun-ASR 转写相关提示

### 2. 音频上传器 (`AudioUploader.tsx`)

- 移除旧的 `.mp3` 单一限制，改用 `ALLOWED_EXTENSIONS`（与后端一致）

### 3. 文本上传器 (`TextUploader.tsx`)

- 保持不变

### 4. 新增说话人分离控制区

在 SubtitlePage 操作区新增可选区域：
- 开关：启用说话人分离
- 条件显示：说话人 1 名称输入框、说话人 2 名称输入框

### 5. 前端服务层 (`services/subtitle.ts`)

- 更新 `alignSubtitle` 函数签名，新增 `diarization`, `speakerFirst`, `speakerSecond` 参数
- 更新 FormData 构建逻辑

### 6. 类型定义 (`types.ts`)

- `SubtitleAlignResult` 保持不变

## 数据流

```
用户上传音频 + 可选文本
       │
       ▼
后端上传音频到 OSS → 获取公网 URL
       │
       ▼
提交 Fun-ASR 异步转写 (dashscope SDK)
       │
       ▼
轮询等待 task 完成 → 获取 transcription_url
       │
       ▼
下载转写结果 JSON (transcripts[].sentences[])
       │
       ├── 有用户文本行？
       │     ├── 是 → segment_by_lines(字符级匹配)
       │     └── 否 → 直接使用 sentences
       │
       ├── 启用说话人分离？
       │     ├── 是 → 合并同说话人连续行 + 替换名称
       │     └── 否 → 保持原样
       │
       ▼
生成 SRT → 返回前端
```

## 风险与边界情况

- **OSS 未配置**：字幕功能不可用，返回友好错误提示
- **DASHSCOPE_API_KEY 未配置**：字幕功能不可用
- **转写超时**：设置最大轮询次数和总超时时间，超时后返回错误
- **文本匹配失败**：降级到按时间间隔自动分段
- **无说话人信息**：diarization 关闭时不显示 speaker 标签

## 影响范围

| 类型 | 文件 |
|------|------|
| 新建 | `app/services/funasr_service.py` |
| 重写 | `app/services/srt_generator.py` |
| 重写 | `app/routers/subtitle.py` |
| 修改 | `app/config.py` |
| 修改 | `app/main.py` |
| 修改 | `.env` |
| 修改 | `.env.example` |
| 删除 | `app/services/alignment_service.py` |
| 修改 | `frontend/src/features/subtitle/SubtitlePage.tsx` |
| 修改 | `frontend/src/features/subtitle/AudioUploader.tsx` |
| 修改 | `frontend/src/services/subtitle.ts` |

# DashScope Audio

基于阿里云百炼 DashScope 的语音处理平台，提供语音转文字、文字转语音、声音克隆和字幕生成等功能。

## 功能特性

- **语音转文字 (ASR)**
  - 实时语音识别：边说边识别，支持 WebSocket 实时传输
  - 录音文件识别：上传音频文件进行转写
  - 支持多种模型：Qwen3-ASR-Flash、Fun-ASR、Paraformer-V2

- **文字转语音 (TTS)**
  - 预设音色合成
  - 支持自定义音色克隆

- **声音克隆**
  - 上传参考音频克隆音色
  - 管理自定义音色列表

- **字幕生成**
  - 音频文件自动识别生成 SRT 字幕
  - 支持上传文案文本对齐时间戳

## 技术栈

- **后端**: FastAPI + Python 3.12+
- **前端**: 原生 JavaScript + Tailwind CSS
- **AI 服务**: 阿里云 DashScope (Qwen ASR / Fun-ASR / CosyVoice)
- **文件存储**: 阿里云 OSS

## 快速开始

### 环境要求

- Python >= 3.12
- [uv](https://docs.astral.sh/uv/) 包管理器

### 安装

1. 克隆项目

```bash
git clone <repository-url>
cd dash-audio
```

2. 安装依赖

```bash
uv sync
```

3. 配置环境变量

```bash
cp .env.example .env
```

编辑 `.env` 文件，填入以下配置：

```env
# DashScope API Key (必填)
DASHSCOPE_API_KEY=your_dashscope_api_key

# OSS 配置 (用于文件上传，可选)
OSS_ACCESS_KEY_ID=your_oss_access_key
OSS_ACCESS_KEY_SECRET=your_oss_secret
OSS_ENDPOINT=oss-cn-hangzhou.aliyuncs.com
OSS_REGION=cn-hangzhou
OSS_BUCKET=your-bucket-name

# 服务器配置 (可选)
HOST=127.0.0.1
PORT=8000
ALLOWED_ORIGINS=*
```

### 运行

```bash
# 使用 uv 运行
uv run python -m app.main
```

服务启动后，访问 http://127.0.0.1:8000 即可使用 Web 界面。

## API 文档

启动服务后访问：

- Swagger UI: http://127.0.0.1:8000/docs
- ReDoc: http://127.0.0.1:8000/redoc

## 项目结构

```
dash-audio/
├── app/
│   ├── routers/          # API 路由
│   │   ├── asr.py        # 语音识别 REST API
│   │   ├── ws_asr.py     # 语音识别 WebSocket
│   │   ├── tts.py        # 语音合成
│   │   ├── voice_enroll.py # 声音克隆
│   │   ├── subtitle.py   # 字幕生成
│   │   └── upload.py     # 文件上传
│   ├── services/         # 业务逻辑
│   │   ├── dashscope_ws.py      # DashScope WebSocket 客户端
│   │   ├── file_transcription.py # 文件转写服务
│   │   ├── oss_service.py        # OSS 上传服务
│   │   └── srt_generator.py      # SRT 字幕生成
│   ├── config.py         # 配置
│   ├── main.py           # 应用入口
│   └── models.py         # 数据模型
├── static/               # 前端静态文件
│   ├── index.html
│   ├── css/
│   └── js/
├── files/                # 生成文件目录
├── uploads/              # 上传文件目录
├── pyproject.toml
└── .env
```

## 支持的模型

### 实时语音识别

| 模型 | 说明 |
|------|------|
| qwen3-asr-flash-realtime | 千问3 ASR Flash，支持多语种高精度识别和情感识别 |
| fun-asr-realtime | Fun-ASR 稳定版，支持中文普通话、方言及英文识别 |

### 录音文件识别

| 模型 | 说明 |
|------|------|
| qwen3-asr-flash-filetrans | 支持最长12小时录音，情感识别，字级别时间戳 |
| fun-asr | 支持歌唱识别，适合会议/直播场景 |
| paraformer-v2 | 支持多语种及多种方言 |

## 许可证

MIT License

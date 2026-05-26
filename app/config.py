"""应用配置 - 环境变量、模型映射、常量"""

import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

# 项目根目录
BASE_DIR = Path(__file__).resolve().parent.parent

# DashScope API
DASHSCOPE_API_KEY = os.getenv("DASHSCOPE_API_KEY", "")
DASHSCOPE_API_BASE = "https://dashscope.aliyuncs.com/api/v1"

# 302.AI 字幕强制对齐 API
# 环境变量 API_KEY_302AI（必需），获取方式: https://302.ai → 控制台 → API Key
ALIGNMENT_API_KEY = os.getenv("API_KEY_302AI")
ALIGNMENT_API_BASE = "https://api.302.ai"
ALIGNMENT_MODEL = "whisper-v3-turbo"
ALIGNMENT_VAD_MODEL = "silero"
ALIGNMENT_ALIGN_MODEL = "tdnn_ffn"

# DashScope WebSocket URLs
DASHSCOPE_REALTIME_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/realtime"
DASHSCOPE_INFERENCE_URL = "wss://dashscope.aliyuncs.com/api-ws/v1/inference"

# OSS 配置
OSS_ACCESS_KEY_ID = os.getenv("OSS_ACCESS_KEY_ID", "")
OSS_ACCESS_KEY_SECRET = os.getenv("OSS_ACCESS_KEY_SECRET", "")
OSS_ENDPOINT = os.getenv("OSS_ENDPOINT", "")
OSS_BUCKET_NAME = os.getenv("OSS_BUCKET", "")
OSS_REGION = os.getenv("OSS_REGION", "")

# 服务器配置
HOST = os.getenv("HOST", "127.0.0.1")
PORT = int(os.getenv("PORT", "8100"))
ALLOWED_ORIGINS = os.getenv("ALLOWED_ORIGINS", "*")

# 目录
FILES_DIR = BASE_DIR / "files"
UPLOADS_DIR = BASE_DIR / "uploads"
STATIC_DIR = BASE_DIR / "static"

# 实时 ASR 模型配置 - 区分不同协议
MODEL_CONFIG = {
    "qwen3-asr-flash-realtime": {
        "protocol": "qwen",
        "sampleRate": 16000,
        "format": "pcm",
    },
    "fun-asr-realtime": {
        "protocol": "dashscope",
        "sampleRate": 16000,
        "format": "pcm",
    },
}

# 录音文件识别模型配置
FILE_TRANSCRIPTION_MODELS = {
    "qwen3-asr-flash-filetrans": {
        "name": "千问3-ASR-Flash-Filetrans",
        "description": "支持最长12小时录音，情感识别，字级别时间戳",
        "type": "qwen",
    },
    "fun-asr": {
        "name": "Fun-ASR",
        "description": "Fun-ASR 稳定版，支持歌唱识别，适合会议/直播场景",
        "type": "funasr",
    },
    "paraformer-v2": {
        "name": "Paraformer-V2",
        "description": "Paraformer V2，支持多语种及多种方言",
        "type": "paraformer",
    },
}

# 允许上传的音频格式
ALLOWED_AUDIO_EXTENSIONS = {".wav", ".mp3",
                            ".m4a", ".ogg", ".aac", ".flac", ".webm"}
MAX_UPLOAD_SIZE = 100 * 1024 * 1024  # 100MB

# TTS 输出文件前缀
TTS_BASIC_OUTPUT_PREFIX = "basic_tts_output_"
TTS_CUSTOM_OUTPUT_PREFIX = "custom_voice_output_"

# 语音注册轮询参数
VOICE_ENROLL_MAX_ATTEMPTS = 20
VOICE_ENROLL_POLL_INTERVAL = 5  # seconds

# SRT 生成参数
SRT_FALLBACK_DURATION_MS = 2000
SRT_CHAR_DURATION_ESTIMATE_MS = 60  # 匹配失败时每字符估算时长（ms），用于粗略估算

# WebSocket 音频包大小限制
WS_AUDIO_CHUNK_SIZE_LIMIT = 1024 * 1024  # 1MB

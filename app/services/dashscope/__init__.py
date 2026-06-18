"""DashScope SDK 统一服务层

集中初始化 DashScope SDK 全局配置，并统一导出各子模块符号。
所有语音功能（TTS/ASR/声音复刻）均通过本包访问。
"""

import logging

import dashscope

from app.config import DASHSCOPE_API_KEY, DASHSCOPE_API_BASE

logger = logging.getLogger(__name__)

# ---- SDK 全局配置 ----
dashscope.api_key = DASHSCOPE_API_KEY
dashscope.base_http_api_url = DASHSCOPE_API_BASE
dashscope.base_websocket_api_url = "wss://dashscope.aliyuncs.com/api-ws/v1/inference"

# ---- Fun-ASR 录音文件转写 ----
from app.services.dashscope.fun_asr import (  # noqa: E402
    submit_task,
    wait_task,
    fetch_task,
    download_result,
    transcribe,
)

# ---- Fun-ASR 实时语音识别 ----
from app.services.dashscope.fun_asr_realtime import (  # noqa: E402
    StreamingRecognizer,
    transcribe_file,
)

# ---- CosyVoice HTTP TTS ----
from app.services.dashscope.cosyvoice_tts import (  # noqa: E402
    synthesize,
    synthesize_stream,
)

# ---- CosyVoice WebSocket TTS ----
from app.services.dashscope.cosyvoice_tts_realtime import (  # noqa: E402
    synthesize as tts_synthesize,
    StreamingSynthesizer,
)

# ---- 声音复刻 ----
from app.services.dashscope.voice_enroll import (  # noqa: E402
    create_voice,
    list_voices,
    query_voice,
    update_voice,
    delete_voice,
)

__all__ = [
    # Fun-ASR file transcription
    "submit_task",
    "wait_task",
    "fetch_task",
    "download_result",
    "transcribe",
    # Fun-ASR realtime
    "StreamingRecognizer",
    "transcribe_file",
    # CosyVoice HTTP TTS
    "synthesize",
    "synthesize_stream",
    # CosyVoice WebSocket TTS
    "tts_synthesize",
    "StreamingSynthesizer",
    # Voice enrollment
    "create_voice",
    "list_voices",
    "query_voice",
    "update_voice",
    "delete_voice",
]

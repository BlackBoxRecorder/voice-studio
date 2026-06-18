"""Fun-ASR 实时语音识别服务

基于 dashscope.audio.asr.Recognition，提供流式和非流式实时语音识别。
"""

import logging
from typing import Any

import dashscope
from dashscope.audio.asr import Recognition, RecognitionCallback, RecognitionResult

from app.config import DASHSCOPE_API_KEY

logger = logging.getLogger(__name__)


def _ensure_api_key() -> None:
    """确保 API Key 已配置"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError(
            "未配置 DASHSCOPE_API_KEY 环境变量，Fun-ASR 实时识别功能不可用"
        )


def _init_sdk() -> None:
    """确保 SDK 全局配置（幂等）"""
    dashscope.api_key = DASHSCOPE_API_KEY
    dashscope.base_websocket_api_url = (
        "wss://dashscope.aliyuncs.com/api-ws/v1/inference"
    )


# ---- StreamingRecognizer ----


class StreamingRecognizer:
    """流式实时语音识别器。

    封装 dashscope SDK Recognition 的 start() / send_audio_frame() / stop() 接口，
    通过 RecognitionCallback 子类回调返回识别结果。

    Usage:
        class MyCallback(RecognitionCallback):
            def on_event(self, result):
                text = result.get_sentence()["text"]
                ...

        callback = MyCallback()
        recognizer = StreamingRecognizer(
            model="fun-asr-realtime",
            format="pcm",
            sample_rate=16000,
            callback=callback,
        )
        recognizer.start()
        recognizer.send_audio_frame(audio_bytes)
        recognizer.stop()
    """

    def __init__(
        self,
        model: str = "fun-asr-realtime",
        format: str = "pcm",
        sample_rate: int = 16000,
        callback: RecognitionCallback | None = None,
        **params: Any,
    ):
        """初始化流式识别器。

        Args:
            model: 模型名称
            format: 音频格式 (pcm/wav/mp3/opus/speex/aac/amr)
            sample_rate: 采样率 (Hz)
            callback: 回调实例，需继承 RecognitionCallback
            **params: 额外参数 (vocabulary_id, semantic_punctuation_enabled 等)
        """
        _ensure_api_key()
        _init_sdk()

        self._recognition = Recognition(
            model=model,
            format=format,
            sample_rate=sample_rate,
            callback=callback,
            **params,
        )

    def start(self) -> None:
        """开始语音识别（建立 WebSocket 连接）"""
        self._recognition.start()

    def send_audio_frame(self, data: bytes) -> None:
        """发送音频帧数据。

        Args:
            data: 原始音频字节数据，建议每包 100ms 左右（1KB-16KB）
        """
        self._recognition.send_audio_frame(data)

    def stop(self) -> None:
        """停止语音识别，阻塞等待服务端处理完剩余音频。"""
        self._recognition.stop()

    @property
    def last_request_id(self) -> str:
        """获取最近一次请求的 request_id"""
        return self._recognition.get_last_request_id()

    @property
    def first_package_delay(self) -> int:
        """获取首包延迟（毫秒），需在任务完成后调用"""
        return self._recognition.get_first_package_delay()

    @property
    def last_package_delay(self) -> int:
        """获取尾包延迟（毫秒），需在任务完成后调用"""
        return self._recognition.get_last_package_delay()


# ---- 非流式文件识别 ----


def transcribe_file(
    file_path: str,
    model: str = "fun-asr-realtime",
    format: str = "wav",
    sample_rate: int = 16000,
    callback: RecognitionCallback | None = None,
    **params: Any,
) -> RecognitionResult:
    """非流式识别本地音频文件。

    阻塞等待识别完成后返回完整结果。

    Args:
        file_path: 本地音频文件路径
        model: 模型名称
        format: 音频格式
        sample_rate: 采样率
        callback: 可选回调
        **params: 额外请求参数

    Returns:
        RecognitionResult 对象
    """
    _ensure_api_key()
    _init_sdk()

    recognition = Recognition(
        model=model,
        format=format,
        sample_rate=sample_rate,
        callback=callback,
        **params,
    )
    return recognition.call(file_path)

"""CosyVoice WebSocket TTS 服务

基于 dashscope.audio.tts_v2.SpeechSynthesizer，提供 WebSocket 方式的非流式、
单向流式和双向流式语音合成。
"""

import logging
from typing import Any

import dashscope
from dashscope.audio.tts_v2 import (
    AudioFormat,
    ResultCallback,
    SpeechSynthesizer,
)

from app.config import DASHSCOPE_API_KEY

logger = logging.getLogger(__name__)


def _ensure_api_key() -> None:
    """确保 API Key 已配置"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY 环境变量，TTS 功能不可用")


def _init_sdk() -> None:
    """确保 SDK 全局配置（幂等）"""
    dashscope.api_key = DASHSCOPE_API_KEY
    dashscope.base_websocket_api_url = (
        "wss://dashscope.aliyuncs.com/api-ws/v1/inference"
    )


# ---- Public Function ----


def synthesize(
    text: str,
    voice: str,
    model: str = "cosyvoice-v3-flash",
    format: AudioFormat | None = AudioFormat.MP3_48000HZ_MONO_256KBPS,
    volume: int = 50,
    speech_rate: float = 1.0,
    pitch_rate: float = 1.0,
    **params: Any,
) -> tuple[bytes, str, int]:
    """非流式语音合成（WebSocket 方式）。

    阻塞等待合成完成，返回完整音频数据和性能指标。

    Args:
        text: 待合成文本（不超过 20000 字符）
        voice: 音色 ID
        model: 模型名称
        format: 音频格式 (AudioFormat enum)
        volume: 音量 [0, 100]
        speech_rate: 语速 [0.5, 2.0]
        pitch_rate: 音调 [0.5, 2.0]
        **params: 其他参数

    Returns:
        tuple: (audio_data: bytes, request_id: str, first_package_delay: int)
    """
    _ensure_api_key()
    _init_sdk()

    synthesizer = SpeechSynthesizer(
        model=model,
        voice=voice,
        format=format,
        volume=volume,
        speech_rate=speech_rate,
        pitch_rate=pitch_rate,
        **params,
    )

    audio_data = synthesizer.call(text)
    request_id = synthesizer.get_last_request_id()
    first_package_delay = synthesizer.get_first_package_delay()

    return audio_data, request_id, first_package_delay


# ---- StreamingSynthesizer ----


class StreamingSynthesizer:
    """流式语音合成器。

    封装 dashscope SDK SpeechSynthesizer 的流式接口：
    - 单向流式：call(text) + 回调接收音频
    - 双向流式：streaming_call(text) + streaming_complete()

    Usage (单向流式):
        class MyCallback(ResultCallback):
            def on_data(self, data: bytes):
                # 处理音频数据
                ...
            def on_complete(self):
                ...

        callback = MyCallback()
        synth = StreamingSynthesizer(
            model="cosyvoice-v3-flash",
            voice="longanyang",
            callback=callback,
        )
        synth.call("今天天气怎么样？")

    Usage (双向流式):
        synth = StreamingSynthesizer(
            model="cosyvoice-v3-flash",
            voice="longanyang",
            callback=callback,
        )
        synth.streaming_call("流式文本片段1")
        synth.streaming_call("流式文本片段2")
        synth.streaming_complete()
    """

    def __init__(
        self,
        model: str = "cosyvoice-v3-flash",
        voice: str = "longanyang",
        format: AudioFormat | None = None,
        volume: int = 50,
        speech_rate: float = 1.0,
        pitch_rate: float = 1.0,
        callback: ResultCallback | None = None,
        **params: Any,
    ):
        """初始化流式合成器。

        Args:
            model: 模型名称
            voice: 音色 ID
            format: 音频格式 (AudioFormat enum)
            volume: 音量 [0, 100]
            speech_rate: 语速 [0.5, 2.0]
            pitch_rate: 音调 [0.5, 2.0]
            callback: 回调实例，需继承 ResultCallback
            **params: 其他参数
        """
        _ensure_api_key()
        _init_sdk()

        self._synthesizer = SpeechSynthesizer(
            model=model,
            voice=voice,
            format=format or AudioFormat.MP3_48000HZ_MONO_256KBPS,
            volume=volume,
            speech_rate=speech_rate,
            pitch_rate=pitch_rate,
            callback=callback,
            **params,
        )

    def call(self, text: str) -> None:
        """单向流式合成。

        一次性发送完整文本，通过回调 on_data 实时接收音频数据。
        文本长度不得超过 20000 字符。

        Args:
            text: 待合成文本
        """
        self._synthesizer.call(text)

    def streaming_call(self, text: str) -> None:
        """发送文本片段（双向流式）。

        可多次调用，累积发送的文本总长度不得超过 20 万字符。
        发送完毕后必须调用 streaming_complete()。

        Args:
            text: 当前文本片段（不超过 20000 字符）
        """
        self._synthesizer.streaming_call(text)

    def streaming_complete(self) -> None:
        """结束双向流式合成。

        通知服务端所有文本已发送完毕，阻塞等待剩余文本合成完成。
        """
        self._synthesizer.streaming_complete()

    @property
    def last_request_id(self) -> str:
        """获取最近一次请求的 request_id"""
        return self._synthesizer.get_last_request_id()

    @property
    def first_package_delay(self) -> int:
        """获取首包延迟（毫秒），需在合成完成后调用"""
        return self._synthesizer.get_first_package_delay()

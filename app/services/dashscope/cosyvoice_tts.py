"""CosyVoice HTTP TTS 服务

基于 dashscope.audio.http_tts.http_speech_synthesizer.HttpSpeechSynthesizer，
提供 HTTP 方式的非流式和流式语音合成。

注意：需要 dashscope SDK >= 1.25.17。当前 SDK 版本若不足，模块导入会静默失败，
相关函数调用时会抛出 RuntimeError 提示升级。
"""

import logging
from typing import Iterator

import dashscope

from app.config import DASHSCOPE_API_KEY

logger = logging.getLogger(__name__)

# 条件导入 — SDK >= 1.25.17 才支持
try:
    from dashscope.audio.http_tts.http_speech_synthesizer import (  # type: ignore[import-untyped]
        HttpSpeechSynthesizer,
    )

    _HTTP_TTS_AVAILABLE = True
except (ImportError, ModuleNotFoundError):
    _HTTP_TTS_AVAILABLE = False
    HttpSpeechSynthesizer = None  # type: ignore


def _ensure_api_key() -> None:
    """确保 API Key 已配置"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY 环境变量，TTS 功能不可用")


def _ensure_http_tts() -> None:
    """确保 HTTP TTS 模块可用"""
    if not _HTTP_TTS_AVAILABLE:
        raise RuntimeError(
            "HTTP TTS 需要 dashscope SDK >= 1.25.17，"
            "请执行: pip install --upgrade dashscope"
        )


def _init_sdk() -> None:
    """确保 SDK 全局配置（幂等）"""
    dashscope.api_key = DASHSCOPE_API_KEY


# ---- Public API ----


def synthesize(
    text: str,
    voice: str,
    model: str = "cosyvoice-v3-flash",
    format: str = "mp3",
    sample_rate: int = 48000,
    volume: int = 50,
    rate: float = 1.0,
    pitch: float = 1.0,
    enable_ssml: bool = False,
    language_hints: list[str] | None = None,
    instruction: str | None = None,
    **params,
) -> dict:
    """非流式语音合成（HTTP 方式），返回音频 URL。

    Args:
        text: 待合成文本（支持 SSML 当 enable_ssml=True）
        voice: 音色 ID
        model: 模型名称，默认 cosyvoice-v3-flash
        format: 音频编码格式 (mp3/pcm/wav/opus)
        sample_rate: 采样率 (Hz)
        volume: 音量 [0, 100]，默认 50
        rate: 语速 [0.5, 2.0]，默认 1.0
        pitch: 音调 [0.5, 2.0]，默认 1.0
        enable_ssml: 是否启用 SSML
        language_hints: 目标语言提示列表
        instruction: 声音风格自然语言指令
        **params: 其他参数 (bit_rate, word_timestamp_enabled 等)

    Returns:
        dict: {audio_url, audio_id, expires_at}
    """
    _ensure_api_key()
    _ensure_http_tts()
    _init_sdk()

    extra_params = {}
    if language_hints:
        extra_params["language_hints"] = language_hints
    if instruction:
        extra_params["instruction"] = instruction
    extra_params.update(params)

    result = HttpSpeechSynthesizer.call(
        model=model,
        text=text,
        voice=voice,
        format=format,
        sample_rate=sample_rate,
        volume=volume,
        rate=rate,
        pitch=pitch,
        enable_ssml=enable_ssml,
        stream=False,
        **extra_params,
    )

    return {
        "audio_url": result.audio_url,
        "audio_id": result.audio_id,
        "expires_at": result.expires_at,
    }


def synthesize_stream(
    text: str,
    voice: str,
    model: str = "cosyvoice-v3-flash",
    format: str = "mp3",
    sample_rate: int = 24000,
    volume: int = 50,
    rate: float = 1.0,
    pitch: float = 1.0,
    enable_ssml: bool = False,
    language_hints: list[str] | None = None,
    instruction: str | None = None,
    **params,
) -> Iterator[bytes]:
    """流式语音合成（HTTP 方式），返回音频数据分片迭代器。

    最后一个 chunk 会携带 audio_url 属性，遍历时需过滤避免音频重复。

    Args:
        text: 待合成文本
        voice: 音色 ID
        model: 模型名称
        format: 音频编码格式
        sample_rate: 采样率
        volume: 音量
        rate: 语速
        pitch: 音调
        enable_ssml: 是否启用 SSML
        language_hints: 目标语言提示
        instruction: 声音风格自然语言指令
        **params: 其他参数

    Yields:
        bytes: 音频数据分片
    """
    _ensure_api_key()
    _ensure_http_tts()
    _init_sdk()

    extra_params = {}
    if language_hints:
        extra_params["language_hints"] = language_hints
    if instruction:
        extra_params["instruction"] = instruction
    extra_params.update(params)

    stream_result = HttpSpeechSynthesizer.call(
        model=model,
        text=text,
        voice=voice,
        format=format,
        sample_rate=sample_rate,
        volume=volume,
        rate=rate,
        pitch=pitch,
        enable_ssml=enable_ssml,
        stream=True,
        **extra_params,
    )

    for chunk in stream_result:
        # 过滤最后一个包含完整音频 URL 的 chunk
        if not chunk.audio_url and chunk.audio_data:
            yield chunk.audio_data

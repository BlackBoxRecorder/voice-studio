"""Pydantic 请求/响应模型"""

from pydantic import BaseModel


class AudioToTextRequest(BaseModel):
    audio_url: str


class CreateVoiceRequest(BaseModel):
    audio_url: str
    prefix: str
    target_model: str = "cosyvoice-v3-plus"


class UpdateVoiceRequest(BaseModel):
    audio_url: str


class CustomVoiceSynthesisRequest(BaseModel):
    text: str
    voice_id: str
    target_model: str = "cosyvoice-v3-plus"


class BasicSynthesisRequest(BaseModel):
    text: str
    voice: str = "longanyang"
    model: str = "cosyvoice-v3-flash"


class AlignSrtResponse(BaseModel):
    """对齐字幕生成响应"""
    success: bool
    srt_content: str | None = None
    segments: list[dict] | None = None
    error: str | None = None

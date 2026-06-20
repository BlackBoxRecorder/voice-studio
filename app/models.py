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
    plain_text: str | None = None
    segments: list[dict] | None = None
    error: str | None = None


class SrtSynthesisResponse(BaseModel):
    """SRT 字幕语音合成响应"""

    success: bool
    output_file: str | None = None
    total_duration_ms: int | None = None
    segments_count: int | None = None
    detail: str | None = None
    error: str | None = None

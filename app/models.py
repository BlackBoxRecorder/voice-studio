"""Pydantic 请求/响应模型"""

from pydantic import BaseModel, Field


class CreateVoiceRequest(BaseModel):
    audio_url: str
    prefix: str
    target_model: str = "cosyvoice-v3.5-plus"


class UpdateVoiceRequest(BaseModel):
    audio_url: str


class CustomVoiceSynthesisRequest(BaseModel):
    text: str = Field(..., max_length=20000)
    voice_id: str
    instruction: str | None = Field(default=None, max_length=100)


class BasicSynthesisRequest(BaseModel):
    text: str = Field(..., max_length=20000)
    voice: str = "longanyang"
    rate: float = Field(default=1.0, ge=0.5, le=2.0)


class AlignSrtResponse(BaseModel):
    """对齐字幕生成响应"""

    success: bool
    srt_content: str | None = None
    plain_text: str | None = None
    segments: list[dict] | None = None
    warnings: list[int] | None = None
    error: str | None = None


class SrtSynthesisResponse(BaseModel):
    """SRT 字幕语音合成响应"""

    success: bool
    output_file: str | None = None
    total_duration_ms: int | None = None
    segments_count: int | None = None
    detail: str | None = None
    error: str | None = None

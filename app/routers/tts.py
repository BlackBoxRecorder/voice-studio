"""TTS 路由 - 文字转语音"""

import uuid
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

from app.config import DASHSCOPE_API_KEY, FILES_DIR, TTS_BASIC_OUTPUT_PREFIX, TTS_CUSTOM_OUTPUT_PREFIX
from app.models import BasicSynthesisRequest, CustomVoiceSynthesisRequest
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tts", tags=["tts"])

dashscope.api_key = DASHSCOPE_API_KEY


@router.post("/basic-synthesis/")
@handle_exceptions("Basic synthesis")
def basic_synthesis(request: BasicSynthesisRequest):
    """基础文本转语音 - 使用系统预设音色
    
    Args:
        request: 合成请求，包含 text(文本), model(模型), voice(音色)
    
    Returns:
        包含 request_id, output_file, first_package_delay 的 JSON 响应
    """
    synthesizer = SpeechSynthesizer(model=request.model, voice=request.voice)
    audio_data = synthesizer.call(request.text)

    if not audio_data:
        raise HTTPException(
            status_code=500,
            detail="Failed to generate audio data: received None or empty data from synthesizer",
        )

    filename = f"{TTS_BASIC_OUTPUT_PREFIX}{uuid.uuid4().hex[:8]}.mp3"
    output_path = FILES_DIR / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "wb") as f:
        f.write(audio_data)

    return JSONResponse(
        content={
            "request_id": synthesizer.get_last_request_id(),
            "output_file": f"/files/{filename}",
            "first_package_delay": synthesizer.get_first_package_delay(),
        }
    )


@router.post("/custom-voice-synthesis/")
@handle_exceptions("Custom voice synthesis")
def custom_voice_synthesis(request: CustomVoiceSynthesisRequest):
    """使用自定义音色将文本转音频
    
    Args:
        request: 合成请求，包含 text(文本), voice_id(音色ID), target_model(目标模型)
    
    Returns:
        包含 request_id, output_file, first_package_delay 的 JSON 响应
    """
    synthesizer = SpeechSynthesizer(
        model=request.target_model, voice=request.voice_id
    )
    audio_data = synthesizer.call(request.text)

    if not audio_data:
        raise HTTPException(
            status_code=500,
            detail="Failed to generate audio data: received None or empty data from synthesizer",
        )

    filename = f"{TTS_CUSTOM_OUTPUT_PREFIX}{uuid.uuid4().hex[:8]}.mp3"
    output_path = FILES_DIR / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "wb") as f:
        f.write(audio_data)

    return JSONResponse(
        content={
            "request_id": synthesizer.get_last_request_id(),
            "output_file": f"/files/{filename}",
            "first_package_delay": synthesizer.get_first_package_delay(),
        }
    )

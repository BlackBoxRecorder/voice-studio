"""TTS 路由 - 文字转语音"""

import uuid
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

from app.config import DASHSCOPE_API_KEY, FILES_DIR
from app.models import BasicSynthesisRequest, CustomVoiceSynthesisRequest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tts", tags=["tts"])

dashscope.api_key = DASHSCOPE_API_KEY


@router.post("/basic-synthesis/")
def basic_synthesis(request: BasicSynthesisRequest):
    """基础文本转语音 - 使用系统预设音色"""
    try:
        synthesizer = SpeechSynthesizer(model=request.model, voice=request.voice)
        audio_data = synthesizer.call(request.text)

        if audio_data is None:
            raise HTTPException(
                status_code=500,
                detail="Failed to generate audio data: received None from synthesizer",
            )

        filename = f"basic_tts_output_{uuid.uuid4().hex[:8]}.mp3"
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
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Basic synthesis failed: {str(e)}")


@router.post("/custom-voice-synthesis/")
def custom_voice_synthesis(request: CustomVoiceSynthesisRequest):
    """使用自定义音色将文本转音频"""
    try:
        synthesizer = SpeechSynthesizer(
            model=request.target_model, voice=request.voice_id
        )
        audio_data = synthesizer.call(request.text)

        if audio_data is None:
            raise HTTPException(
                status_code=500,
                detail="Failed to generate audio data: received None from synthesizer",
            )

        filename = f"custom_voice_output_{uuid.uuid4().hex[:8]}.mp3"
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
    except HTTPException:
        raise
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Custom voice synthesis failed: {str(e)}"
        )

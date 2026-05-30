"""TTS 路由 - 文字转语音"""

import uuid
import logging
from pathlib import Path

from fastapi import APIRouter, HTTPException, UploadFile, File, Form
from fastapi.responses import JSONResponse

import dashscope
from dashscope.audio.tts_v2 import SpeechSynthesizer

from app.config import (
    DASHSCOPE_API_KEY,
    FILES_DIR,
    TTS_BASIC_OUTPUT_PREFIX,
    TTS_CUSTOM_OUTPUT_PREFIX,
)
from app.models import (
    BasicSynthesisRequest,
    CustomVoiceSynthesisRequest,
    SrtSynthesisResponse,
)
from app.utils import handle_exceptions
from app.services.srt_parser import parse_srt
from app.services.srt_tts_service import SrtTtsService, save_audio_file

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


@router.post("/srt-synthesis/")
async def srt_synthesis(
    srt_file: UploadFile = File(...),
    voice_id: str = Form(...),
    voice_type: str = Form("basic"),
):
    """根据 SRT 字幕文件合成语音

    解析 SRT 文件中的时间戳，逐段合成语音并确保时间轴同步。

    Args:
        srt_file: SRT 字幕文件
        voice_id: 音色 ID（预设音色或自定义音色）
        voice_type: 音色类型 ("basic" 或 "custom"，默认 "basic")

    Returns:
        包含 success, output_file, total_duration_ms, segments_count 的 JSON 响应
    """
    # 读取并解析 SRT 文件
    try:
        srt_content = await srt_file.read()
        srt_text = srt_content.decode("utf-8")
        srt_segments = parse_srt(srt_text)
    except UnicodeDecodeError:
        return JSONResponse(
            content=SrtSynthesisResponse(
                success=False,
                error="SRT 文件编码错误，请使用 UTF-8 编码",
            ).model_dump()
        )
    except ValueError as e:
        return JSONResponse(
            content=SrtSynthesisResponse(
                success=False,
                error=f"SRT 文件解析失败: {e}",
            ).model_dump()
        )

    # 调用 SRT TTS 合成服务
    try:
        service = SrtTtsService()
        audio_data, total_duration_ms, segments_count = await service.synthesize(
            srt_segments=srt_segments,
            voice_id=voice_id,
            voice_type=voice_type,
        )
    except ValueError as e:
        return JSONResponse(
            content=SrtSynthesisResponse(
                success=False,
                error=f"语音合成失败: {e}",
            ).model_dump()
        )
    except Exception as e:
        logger.error(f"[SRT TTS] 合成异常: {e}")
        return JSONResponse(
            content=SrtSynthesisResponse(
                success=False,
                error="语音合成过程中发生内部错误",
            ).model_dump()
        )

    # 保存音频文件
    try:
        filename, output_path = save_audio_file(audio_data)
    except Exception as e:
        logger.error(f"[SRT TTS] 文件保存失败: {e}")
        return JSONResponse(
            content=SrtSynthesisResponse(
                success=False,
                error="音频文件保存失败",
            ).model_dump()
        )

    return JSONResponse(
        content=SrtSynthesisResponse(
            success=True,
            output_file=output_path,
            total_duration_ms=total_duration_ms,
            segments_count=segments_count,
            detail="合成完成",
        ).model_dump()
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
    synthesizer = SpeechSynthesizer(model=request.target_model, voice=request.voice_id)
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

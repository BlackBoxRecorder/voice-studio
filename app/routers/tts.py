"""TTS 路由 - 文字转语音"""

import logging

from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse

from app.models import (
    BasicSynthesisRequest,
    CustomVoiceSynthesisRequest,
    SrtSynthesisResponse,
)
from app.utils import handle_exceptions, weighted_char_count
from app.services.srt_parser import parse_srt
from app.services.srt_tts_service import SrtTtsService, save_audio_file
from app.services.dashscope import cosyvoice_tts

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tts", tags=["tts"])


@router.post("/basic-synthesis/")
@handle_exceptions("Basic synthesis")
def basic_synthesis(request: BasicSynthesisRequest):
    """基础文本转语音 - 使用系统预设音色

    Args:
        request: 合成请求，包含 text(文本), model(模型), voice(音色)

    Returns:
        包含 audio_url, audio_id, expires_at 的 JSON 响应
    """
    result = cosyvoice_tts.synthesize(
        text=request.text,
        voice=request.voice,
        model="cosyvoice-v3-flash",
        rate=request.rate,
    )

    return JSONResponse(
        content={
            "audio_url": result["audio_url"],
            "audio_id": result["audio_id"],
            "expires_at": result["expires_at"],
        }
    )


@router.post("/srt-synthesis/")
async def srt_synthesis(
    srt_file: UploadFile = File(...),
    voice_id: str = Form(...),
    voice_type: str = Form("basic"),
    rate: float = Form(1.0),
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
            rate=rate,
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
        request: 合成请求，包含 text(文本), voice_id(音色ID), instruction(声音指令)

    Returns:
        包含 audio_url, audio_id, expires_at 的 JSON 响应
    """
    # 加权字符数校验
    if request.instruction:
        if weighted_char_count(request.instruction) > 100:
            return JSONResponse(
                content={"error": "指令文本超过 100 字符限制"},
                status_code=422,
            )

    result = cosyvoice_tts.synthesize(
        text=request.text,
        voice=request.voice_id,
        model="cosyvoice-v3.5-flash",
        instruction=request.instruction or None,
    )

    return JSONResponse(
        content={
            "audio_url": result["audio_url"],
            "audio_id": result["audio_id"],
            "expires_at": result["expires_at"],
        }
    )

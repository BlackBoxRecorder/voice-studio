"""TTS 路由 - 文字转语音"""

import asyncio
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
from app.services.task_manager import task_manager, TaskStatus
from app.services.dashscope import cosyvoice_tts

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/tts", tags=["tts"])


@router.post("/basic-synthesis/")
@handle_exceptions("Basic synthesis")
def basic_synthesis(request: BasicSynthesisRequest):
    """基础文本转语音 - 使用系统预设音色

    Args:
        request: 合成请求，包含 text(文本), voice(音色), rate(语速)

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


@router.post("/srt-synthesis/submit")
@handle_exceptions("SRT synthesis submit")
async def srt_synthesis_submit(
    srt_file: UploadFile = File(...),
    voice_id: str = Form(...),
    voice_type: str = Form("basic"),
    rate: float = Form(1.0),
):
    """提交 SRT 字幕语音合成任务，立即返回 task_id

    解析 SRT 文件后创建后台任务异步合成，前端通过
    GET /srt-synthesis/{task_id}/status 轮询进度。

    Args:
        srt_file: SRT 字幕文件
        voice_id: 音色 ID（预设音色或自定义音色）
        voice_type: 音色类型 ("basic" 或 "custom"，默认 "basic")
        rate: 语速 [0.5, 2.0]

    Returns:
        {"task_id": "abc123"}
    """
    # 读取并解析 SRT 文件
    try:
        srt_content = await srt_file.read()
        srt_text = srt_content.decode("utf-8")
        srt_segments = parse_srt(srt_text)
    except UnicodeDecodeError:
        return JSONResponse(
            content={"error": "SRT 文件编码错误，请使用 UTF-8 编码"},
            status_code=400,
        )
    except ValueError as e:
        return JSONResponse(
            content={"error": f"SRT 文件解析失败: {e}"},
            status_code=400,
        )

    # 校验片段数
    if not srt_segments:
        return JSONResponse(
            content={"error": "SRT 文件无有效片段"},
            status_code=400,
        )

    MAX_SRT_SEGMENTS = 500
    if len(srt_segments) > MAX_SRT_SEGMENTS:
        return JSONResponse(
            content={
                "error": (
                    f"SRT 片段数超过上限（最多 {MAX_SRT_SEGMENTS} 个），"
                    f"当前 {len(srt_segments)} 个"
                )
            },
            status_code=400,
        )

    # 创建任务
    info = task_manager.create(len(srt_segments))

    # 启动后台协程执行合成
    async def run_synthesis() -> None:
        try:
            service = SrtTtsService()

            def on_progress(done: int, total: int) -> None:
                task_manager.update_progress(info.task_id, done)

            audio_data, total_ms, count = await service.synthesize_with_progress(
                srt_segments=srt_segments,
                voice_id=voice_id,
                voice_type=voice_type,
                rate=rate,
                on_progress=on_progress,
            )

            filename, output_path = save_audio_file(audio_data)
            task_manager.mark_succeeded(
                info.task_id,
                {
                    "output_file": output_path,
                    "total_duration_ms": total_ms,
                    "segments_count": count,
                },
            )
        except Exception as e:
            logger.error(f"[SRT TTS] 任务 {info.task_id} 失败: {e}")
            task_manager.mark_failed(info.task_id, str(e))

    info._task = asyncio.create_task(run_synthesis())

    return JSONResponse(content={"task_id": info.task_id})


@router.get("/srt-synthesis/{task_id}/status")
async def srt_synthesis_status(task_id: str):
    """查询 SRT 合成任务状态

    Args:
        task_id: 提交任务时返回的任务 ID

    Returns:
        {
            "status": "PENDING" | "PROCESSING" | "SUCCEEDED" | "FAILED",
            "progress": {"done": 15, "total": 80},
            "result": {...},  // 仅在 SUCCEEDED 时包含
            "error": "..."     // 仅在 FAILED 时包含
        }
    """
    info = task_manager.get(task_id)
    if info is None:
        return JSONResponse(
            content={
                "status": "UNKNOWN",
                "error": "任务不存在或已过期",
            },
            status_code=200,
        )

    response: dict = {
        "status": info.status.value,
        "progress": {
            "done": info.progress,
            "total": info.total_segments,
        },
    }

    if info.status == TaskStatus.SUCCEEDED:
        response["result"] = info.result
    elif info.status == TaskStatus.FAILED:
        response["error"] = info.error

    return response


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
        model="cosyvoice-v3.5-plus",
        instruction=request.instruction or None,
    )

    return JSONResponse(
        content={
            "audio_url": result["audio_url"],
            "audio_id": result["audio_id"],
            "expires_at": result["expires_at"],
        }
    )

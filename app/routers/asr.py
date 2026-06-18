"""ASR 路由 - 文件转写 REST API"""

import logging

from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from http import HTTPStatus

from app.config import (
    DASHSCOPE_API_KEY,
    MODEL_CONFIG,
    FILE_TRANSCRIPTION_MODELS,
    ALLOWED_AUDIO_EXTENSIONS,
)
from app.models import AudioToTextRequest
from app.services.dashscope import fun_asr
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["asr"])


@router.get("/health")
async def health_check():
    """健康检查

    Returns:
        包含 status, service, models 的 JSON 响应
    """
    return {
        "status": "ok",
        "service": "dash-audio",
        "models": list(MODEL_CONFIG.keys()),
    }


@router.get("/models")
async def get_models():
    """获取可用模型列表

    Returns:
        包含 realtime(实时模型) 和 fileTranscription(录音文件模型) 的 JSON 响应
    """
    return {
        "realtime": [
            {
                "group": "Fun-ASR",
                "items": [
                    {
                        "id": "fun-asr-realtime",
                        "name": "fun-asr-realtime (推荐)",
                        "description": "Fun-ASR 稳定版，支持中文普通话、方言及英文识别，16kHz采样率",
                    },
                ],
            },
        ],
        "fileTranscription": [
            {
                "group": "Fun-ASR 录音文件识别",
                "items": [
                    {
                        "id": "fun-asr",
                        "name": "fun-asr",
                        "description": "Fun-ASR 稳定版，支持歌唱识别，适合会议/直播场景",
                    },
                ],
            },
        ],
    }


@router.post("/asr/audio-to-text/")
@handle_exceptions("ASR processing")
async def audio_to_text(request: AudioToTextRequest):
    """录音文件转文字 - 接受音频 URL（Fun-ASR SDK）

    Args:
        request: 转写请求，包含 audio_url(音频URL)

    Returns:
        包含 status, task_id, task_status, result 的 JSON 响应
    """
    try:
        # 提交任务
        task_id = fun_asr.submit_task(request.audio_url)

        # 轮询等待
        transcribe_response = fun_asr.fetch_task(task_id)

        max_retries = 60
        retry_count = 0
        while retry_count < max_retries:
            task_status = transcribe_response.output.task_status
            if task_status in ("SUCCEEDED", "FAILED"):
                break
            import asyncio

            await asyncio.sleep(2)
            transcribe_response = fun_asr.fetch_task(task_id)
            retry_count += 1

        if retry_count >= max_retries:
            return JSONResponse(
                content={
                    "status": "failed",
                    "error": "Transcription timeout: exceeded maximum polling attempts",
                }
            )

        if transcribe_response.status_code == HTTPStatus.OK:
            results = transcribe_response.output.results
            # 下载转录结果
            for item in results:
                if (
                    item.get("subtask_status") == "SUCCEEDED"
                    and "transcription_url" in item
                ):
                    try:
                        import httpx

                        async with httpx.AsyncClient() as client:
                            resp = await client.get(item["transcription_url"])
                            if resp.status_code == 200:
                                item["transcription_data"] = resp.json()
                    except Exception as e:
                        logger.error(
                            f"Failed to download transcription: {e}", exc_info=True
                        )

            return JSONResponse(
                content={
                    "status": "success",
                    "task_id": transcribe_response.output.task_id,
                    "task_status": transcribe_response.output.task_status,
                    "result": results,
                }
            )
        else:
            return JSONResponse(
                content={
                    "status": "failed",
                    "error": f"Transcription failed with status code: {transcribe_response.status_code}",
                }
            )
    except RuntimeError as e:
        return JSONResponse(content={"status": "failed", "error": str(e)})


@router.post("/transcription/submit")
@handle_exceptions("提交转写任务")
async def transcription_submit(
    audio: UploadFile = File(...),
    model: str = Form("fun-asr"),
):
    """提交文件转写任务（上传音频文件）

    Args:
        audio: 音频文件
        model: ASR 模型名称，默认 fun-asr

    Returns:
        包含 taskId 和 status 的 JSON 响应

    Raises:
        HTTPException: 不支持的模型时返回 400
    """
    if model not in FILE_TRANSCRIPTION_MODELS:
        raise HTTPException(status_code=400, detail=f"不支持的模型: {model}")

    if not DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="未配置 DASHSCOPE_API_KEY")

    # 保存上传文件到本地
    import os

    audio_data = await audio.read()
    ext = os.path.splitext(audio.filename or "audio.wav")[1] or ".wav"
    import uuid

    filename = f"transcription_{uuid.uuid4().hex[:8]}{ext}"

    from app.config import UPLOADS_DIR

    upload_path = UPLOADS_DIR / filename
    upload_path.parent.mkdir(exist_ok=True)
    with open(upload_path, "wb") as f:
        f.write(audio_data)

    # 提交 Fun-ASR 转写任务（需要公网 URL，此处先用 base64 data URI）
    import base64

    mime_type = audio.content_type or "audio/wav"
    base64_audio = base64.b64encode(audio_data).decode("utf-8")
    data_uri = f"data:{mime_type};base64,{base64_audio}"

    task_id = fun_asr.submit_task(data_uri)
    return JSONResponse(
        content={
            "success": True,
            "taskId": task_id,
            "model": model,
            "status": "PENDING",
        }
    )


@router.get("/transcription/query/{task_id}")
@handle_exceptions("查询任务状态")
async def transcription_query(task_id: str):
    """查询转写任务状态

    Args:
        task_id: 任务ID

    Returns:
        包含 taskId, status, result 的 JSON 响应
    """
    try:
        task_response = fun_asr.fetch_task(task_id)
        output = task_response.output
        task_status = output.task_status

        transcription_result = None
        fetch_error = None

        if task_status == "SUCCEEDED":
            results = output.get("results", [])
            for item in results:
                if item.get("subtask_status") == "SUCCEEDED":
                    transcription_url = item.get("transcription_url")
                    if transcription_url:
                        try:
                            import httpx

                            async with httpx.AsyncClient(timeout=30.0) as client:
                                resp = await client.get(transcription_url)
                                resp.raise_for_status()
                                transcription_result = resp.json()
                        except Exception as e:
                            fetch_error = str(e)
                            logger.error(f"获取转写结果失败: {e}")
                    break

        return JSONResponse(
            content={
                "success": task_status == "SUCCEEDED"
                and transcription_result is not None,
                "taskId": task_id,
                "status": task_status,
                "rawOutput": output,
                "transcription": transcription_result,
                "fetchError": fetch_error,
            }
        )
    except RuntimeError as e:
        return JSONResponse(
            content={
                "success": False,
                "taskId": task_id,
                "status": "FAILED",
                "error": str(e),
            }
        )

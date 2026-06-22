"""ASR 路由 - 文件转写 REST API"""

import base64
import logging
import os
import uuid

import httpx
from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

from app.config import (
    DASHSCOPE_API_KEY,
    UPLOADS_DIR,
)
from app.services.dashscope import fun_asr
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["asr"])


@router.post("/transcription/submit")
@handle_exceptions("提交转写任务")
async def transcription_submit(
    audio: UploadFile = File(...),
):
    """提交文件转写任务（上传音频文件）

    Args:
        audio: 音频文件

    Returns:
        包含 taskId 和 status 的 JSON 响应
    """
    if not DASHSCOPE_API_KEY:
        raise HTTPException(status_code=500, detail="未配置 DASHSCOPE_API_KEY")

    # 保存上传文件到本地
    audio_data = await audio.read()
    ext = os.path.splitext(audio.filename or "audio.wav")[1] or ".wav"
    filename = f"transcription_{uuid.uuid4().hex[:8]}{ext}"

    upload_path = UPLOADS_DIR / filename
    upload_path.parent.mkdir(exist_ok=True)
    with open(upload_path, "wb") as f:
        f.write(audio_data)

    # 提交 Fun-ASR 转写任务（需要公网 URL，此处先用 base64 data URI）
    mime_type = audio.content_type or "audio/wav"
    base64_audio = base64.b64encode(audio_data).decode("utf-8")
    data_uri = f"data:{mime_type};base64,{base64_audio}"

    task_id = fun_asr.submit_task(data_uri)
    return JSONResponse(
        content={
            "success": True,
            "taskId": task_id,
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
                    logger.info(f"[FunASR] 下载转写结果: url={transcription_url}")
                    if transcription_url:
                        try:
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

"""ASR 路由 - 文件转写 REST API"""

import os
import asyncio
import logging
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, Form, HTTPException
from fastapi.responses import JSONResponse
from http import HTTPStatus
import httpx

import dashscope
from dashscope.audio.asr import Transcription

from app.config import (
    DASHSCOPE_API_KEY,
    MODEL_CONFIG,
    FILE_TRANSCRIPTION_MODELS,
    UPLOADS_DIR,
    ALLOWED_AUDIO_EXTENSIONS,
)
from app.models import AudioToTextRequest
from app.services.file_transcription import submit_transcription, query_transcription
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["asr"])

# 确保 dashscope api key 设置
dashscope.api_key = DASHSCOPE_API_KEY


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
                "group": "Qwen ASR",
                "items": [
                    {
                        "id": "qwen3-asr-flash-realtime",
                        "name": "qwen3-asr-flash-realtime (推荐)",
                        "description": "千问3 ASR Flash 实时语音识别，支持多语种高精度识别和情感识别",
                    },
                ],
            },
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
                "group": "千问录音文件识别",
                "items": [
                    {
                        "id": "qwen3-asr-flash-filetrans",
                        "name": "qwen3-asr-flash-filetrans",
                        "description": "支持最长12小时录音，情感识别，字级别时间戳",
                    }
                ],
            },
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
            {
                "group": "Paraformer 录音文件识别",
                "items": [
                    {
                        "id": "paraformer-v2",
                        "name": "paraformer-v2",
                        "description": "Paraformer V2，支持多语种及多种方言",
                    }
                ],
            },
        ],
    }


@router.post("/asr/audio-to-text/")
@handle_exceptions("ASR processing")
async def audio_to_text(request: AudioToTextRequest):
    """录音文件转文字 - 接受音频 URL（异步 DashScope SDK 方式）
    
    Args:
        request: 转写请求，包含 audio_url(音频URL)
    
    Returns:
        包含 status, task_id, task_status, result 的 JSON 响应
    """
    transcribe_response = Transcription.async_call(
        model="fun-asr", file_urls=[request.audio_url]
    )

    # 超时控制：最多轮询 60 次，每次等待 2 秒
    max_retries = 60
    retry_count = 0
    while retry_count < max_retries:
        if transcribe_response.output.task_status in ("SUCCEEDED", "FAILED"):
            break
        await asyncio.sleep(2)
        transcribe_response = Transcription.fetch(
            task=transcribe_response.output.task_id
        )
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
                    async with httpx.AsyncClient() as client:
                        resp = await client.get(item["transcription_url"])
                        if resp.status_code == 200:
                            item["transcription_data"] = resp.json()
                except Exception as e:
                    logger.error(f"Failed to download transcription: {e}", exc_info=True)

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


@router.post("/transcription/submit")
@handle_exceptions("提交转写任务")
async def transcription_submit(
    audio: UploadFile = File(...),
    model: str = Form("qwen3-asr-flash-filetrans"),
):
    """提交文件转写任务（上传音频文件 + 模型）
    
    Args:
        audio: 音频文件
        model: ASR 模型名称，默认为 qwen3-asr-flash-filetrans
    
    Returns:
        包含 taskId 和 status 的 JSON 响应
    
    Raises:
        HTTPException: 不支持的模型时返回 400
    """
    if model not in FILE_TRANSCRIPTION_MODELS:
        raise HTTPException(status_code=400, detail=f"不支持的模型: {model}")

    audio_data = await audio.read()
    mime_type = audio.content_type or "audio/wav"
    result = await submit_transcription(audio_data, model, mime_type)
    return JSONResponse(content=result)


@router.get("/transcription/query/{task_id}")
@handle_exceptions("查询任务状态")
async def transcription_query(task_id: str):
    """查询转写任务状态
    
    Args:
        task_id: 任务ID
    
    Returns:
        包含 taskId, status, result 的 JSON 响应
    """
    result = await query_transcription(task_id)
    return JSONResponse(content=result)

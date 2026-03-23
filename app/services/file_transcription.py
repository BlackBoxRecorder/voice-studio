"""文件转写服务 - DashScope REST API submit + query"""

import base64
import logging

import httpx

from app.config import DASHSCOPE_API_KEY, DASHSCOPE_API_BASE, FILE_TRANSCRIPTION_MODELS

logger = logging.getLogger(__name__)


async def submit_transcription(audio_data: bytes, model: str, mime_type: str) -> dict:
    """提交文件转写任务，返回 task_id"""
    model_config = FILE_TRANSCRIPTION_MODELS.get(model)
    if not model_config:
        raise ValueError(f"不支持的模型: {model}")

    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY")

    base64_audio = base64.b64encode(audio_data).decode("utf-8")
    data_uri = f"data:{mime_type};base64,{base64_audio}"

    if model_config["type"] == "qwen":
        request_body = {
            "model": model,
            "input": {"file_url": data_uri},
            "parameters": {
                "enable_itn": False,
                "enable_words": True,
                "channel_id": [0],
            },
        }
    else:
        # Fun-ASR / Paraformer
        request_body = {
            "model": model,
            "input": {"file_urls": [data_uri]},
            "parameters": {
                "enable_itn": False,
                "enable_words": True,
            },
        }

    async with httpx.AsyncClient(timeout=60.0) as client:
        response = await client.post(
            f"{DASHSCOPE_API_BASE}/services/audio/asr/transcription",
            json=request_body,
            headers={
                "Authorization": f"Bearer {DASHSCOPE_API_KEY}",
                "Content-Type": "application/json",
                "X-DashScope-Async": "enable",
            },
        )
        response.raise_for_status()
        data = response.json()

    task_id = data.get("output", {}).get("task_id")
    if not task_id:
        raise RuntimeError(f"提交任务失败，未获取到 task_id: {data}")

    logger.info(f"[FileTranscription] 任务提交成功: taskId={task_id}")
    return {"success": True, "taskId": task_id, "model": model, "status": "PENDING"}


async def query_transcription(task_id: str) -> dict:
    """查询转写任务状态"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY")

    async with httpx.AsyncClient(timeout=30.0) as client:
        response = await client.get(
            f"{DASHSCOPE_API_BASE}/tasks/{task_id}",
            headers={
                "Authorization": f"Bearer {DASHSCOPE_API_KEY}",
                "X-DashScope-Async": "enable",
            },
        )
        response.raise_for_status()
        data = response.json()

    output = data.get("output", {})
    task_status = output.get("task_status")

    logger.info(f"[FileTranscription] 任务状态: taskId={task_id}, status={task_status}")

    transcription_result = None
    fetch_error = None

    if task_status == "SUCCEEDED":
        # 检查 result 或 results
        result_item = output.get("result") or (
            output.get("results", [None])[0] if output.get("results") else None
        )

        if result_item:
            transcription_url = result_item.get("transcription_url")
            if transcription_url:
                try:
                    async with httpx.AsyncClient(timeout=30.0) as client:
                        resp = await client.get(transcription_url)
                        resp.raise_for_status()
                        transcription_result = resp.json()
                except Exception as e:
                    fetch_error = str(e)
                    logger.error(f"[FileTranscription] 获取转写结果失败: {e}")
            else:
                # 有些模型直接返回结果
                text = result_item.get("text") or result_item.get("transcript")
                if text:
                    transcription_result = {"text": text}
        else:
            # 检查是否直接有 text 字段
            if output.get("text"):
                transcription_result = {"text": output["text"]}

    return {
        "success": task_status == "SUCCEEDED" and transcription_result is not None,
        "taskId": task_id,
        "status": task_status,
        "rawOutput": output,
        "transcription": transcription_result,
        "fetchError": fetch_error,
    }

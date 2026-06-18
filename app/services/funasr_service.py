"""Fun-ASR 异步转写服务 — 提交 / 轮询 / 下载结果

基于阿里云 DashScope Fun-ASR 模型，封装异步音频转写的完整生命周期。
"""

import json
import logging
from http import HTTPStatus
from urllib import request as urllib_request

import dashscope
from dashscope.audio.asr import Transcription

from app.config import DASHSCOPE_API_KEY, DASHSCOPE_API_BASE

logger = logging.getLogger(__name__)

# 轮询参数
MAX_POLL_ATTEMPTS = 120  # 最多轮询 120 次
POLL_INTERVAL_SECONDS = 5  # 每次间隔 5 秒
# 总超时 ≈ 120 * 5 = 600 秒 (10 分钟)


def _ensure_api_key() -> None:
    """确保 API Key 已配置，否则抛出 RuntimeError"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY 环境变量，Fun-ASR 转写功能不可用")


def submit_transcription(audio_url: str, diarization: bool = False) -> str:
    """提交 Fun-ASR 异步转写任务。

    Args:
        audio_url: 音频文件的公网可访问 URL
        diarization: 是否启用说话人分离

    Returns:
        task_id 字符串

    Raises:
        RuntimeError: API Key 未配置或提交失败
    """
    _ensure_api_key()
    dashscope.api_key = DASHSCOPE_API_KEY
    dashscope.base_http_api_url = DASHSCOPE_API_BASE

    logger.info(
        f"[FunASR] 提交转写任务: audio_url={audio_url[:80]}..., "
        f"diarization={diarization}"
    )

    task_response = Transcription.async_call(
        model="fun-asr",
        file_urls=[audio_url],
        language_hints=["zh", "en"],
        diarization_enabled=diarization,
    )

    if task_response.status_code != HTTPStatus.OK:
        error_msg = (
            f"Fun-ASR 任务提交失败: status={task_response.status_code}, "
            f"output={task_response.output}"
        )
        logger.error(f"[FunASR] {error_msg}")
        raise RuntimeError(error_msg)

    task_id = task_response.output.task_id
    logger.info(f"[FunASR] 任务已提交: task_id={task_id}")
    return task_id


def wait_transcription(task_id: str) -> str:
    """轮询等待 Fun-ASR 转写任务完成。

    Args:
        task_id: submit_transcription 返回的 task_id

    Returns:
        transcription_url — 转写结果 JSON 的下载地址

    Raises:
        RuntimeError: API Key 未配置、任务失败或超时
    """
    _ensure_api_key()
    dashscope.api_key = DASHSCOPE_API_KEY
    dashscope.base_http_api_url = DASHSCOPE_API_BASE

    logger.info(f"[FunASR] 等待转写完成: task_id={task_id}")

    wait_response = Transcription.wait(
        task=task_id,
        max_wait=MAX_POLL_ATTEMPTS * POLL_INTERVAL_SECONDS,
    )

    if wait_response.status_code != HTTPStatus.OK:
        error_msg = (
            f"Fun-ASR 转写失败: task_id={task_id}, "
            f"status={wait_response.status_code}, output={wait_response.output}"
        )
        logger.error(f"[FunASR] {error_msg}")
        raise RuntimeError(error_msg)

    # 提取 transcription_url
    results = wait_response.output.get("results", [])
    if not results:
        raise RuntimeError(f"Fun-ASR 返回结果为空: task_id={task_id}")

    transcription_url = None
    for item in results:
        if item.get("subtask_status") == "SUCCEEDED":
            transcription_url = item.get("transcription_url")
            if transcription_url:
                break

    if not transcription_url:
        raise RuntimeError(f"Fun-ASR 结果中未找到 transcription_url: task_id={task_id}")

    logger.info(f"[FunASR] 转写完成: task_id={task_id}")
    return transcription_url


def fetch_result(transcription_url: str) -> dict:
    """从转录结果 URL 下载 JSON。

    Args:
        transcription_url: wait_transcription 返回的下载地址

    Returns:
        完整转写结果 dict（含 transcripts[].sentences[]）
    """
    logger.info(f"[FunASR] 下载转写结果: url={transcription_url[:80]}...")
    response = urllib_request.urlopen(transcription_url)
    result_data = json.loads(response.read().decode("utf-8"))
    logger.info(
        f"[FunASR] 结果下载完成: transcripts={len(result_data.get('transcripts', []))}"
    )
    return result_data

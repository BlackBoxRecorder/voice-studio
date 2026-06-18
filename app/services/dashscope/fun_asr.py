"""Fun-ASR 录音文件转写服务

基于 dashscope.audio.asr.Transcription，封装异步转写的完整生命周期：
提交任务 → 等待/轮询 → 下载结果。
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
MAX_POLL_ATTEMPTS = 120  # 最多轮询次数
POLL_INTERVAL_SECONDS = 5  # 每次间隔秒数
# 总超时 ≈ 120 * 5 = 600 秒 (10 分钟)


def _ensure_api_key() -> None:
    """确保 API Key 已配置"""
    if not DASHSCOPE_API_KEY:
        raise RuntimeError("未配置 DASHSCOPE_API_KEY 环境变量，Fun-ASR 转写功能不可用")


def _init_sdk() -> None:
    """确保 SDK 全局配置（幂等）"""
    dashscope.api_key = DASHSCOPE_API_KEY
    dashscope.base_http_api_url = DASHSCOPE_API_BASE


# ---- Public API ----


def submit_task(
    audio_url: str,
    diarization_enabled: bool = False,
    speaker_count: int | None = None,
    language_hints: list[str] | None = None,
    channel_id: list[int] | None = None,
    vocabulary_id: str | None = None,
) -> str:
    """提交 Fun-ASR 异步转写任务。

    Args:
        audio_url: 音频文件的公网可访问 URL
        diarization_enabled: 是否启用说话人分离
        speaker_count: 说话人数量参考值（2-100）
        language_hints: 语言提示列表，如 ["zh", "en"]
        channel_id: 音轨索引列表，如 [0]
        vocabulary_id: 热词 ID

    Returns:
        task_id 字符串

    Raises:
        RuntimeError: API Key 未配置或提交失败
    """
    _ensure_api_key()
    _init_sdk()

    logger.info(
        f"[FunASR] 提交转写任务: audio_url={audio_url[:80]}..., "
        f"diarization={diarization_enabled}"
    )

    # 构建额外参数
    extra_params = {}
    if language_hints:
        extra_params["language_hints"] = language_hints
    if channel_id:
        extra_params["channel_id"] = channel_id
    if vocabulary_id:
        extra_params["vocabulary_id"] = vocabulary_id

    task_response = Transcription.async_call(
        model="fun-asr",
        file_urls=[audio_url],
        diarization_enabled=diarization_enabled,
        speaker_count=speaker_count,
        **extra_params,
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


def wait_task(task_id: str, max_wait: int | None = None) -> str:
    """阻塞等待 Fun-ASR 转写任务完成。

    Args:
        task_id: submit_task 返回的 task_id
        max_wait: 最大等待秒数，默认使用 MAX_POLL_ATTEMPTS * POLL_INTERVAL_SECONDS

    Returns:
        transcription_url — 转写结果 JSON 的下载地址

    Raises:
        RuntimeError: 任务失败、超时或结果为空
    """
    _ensure_api_key()
    _init_sdk()

    if max_wait is None:
        max_wait = MAX_POLL_ATTEMPTS * POLL_INTERVAL_SECONDS

    logger.info(f"[FunASR] 等待转写完成: task_id={task_id}")

    wait_response = Transcription.wait(task=task_id, max_wait=max_wait)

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


def fetch_task(task_id: str):
    """异步查询任务状态（不阻塞）。

    Args:
        task_id: submit_task 返回的 task_id

    Returns:
        TranscriptionResponse — SDK 响应对象
    """
    _ensure_api_key()
    _init_sdk()

    return Transcription.fetch(task=task_id)


def download_result(transcription_url: str) -> dict:
    """从转录结果 URL 下载 JSON。

    Args:
        transcription_url: wait_task 返回的下载地址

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


def transcribe(
    audio_url: str,
    diarization_enabled: bool = False,
    speaker_count: int | None = None,
    language_hints: list[str] | None = None,
    channel_id: list[int] | None = None,
    vocabulary_id: str | None = None,
) -> dict:
    """一键转写：提交 → 等待 → 下载。

    Args:
        audio_url: 音频文件的公网可访问 URL
        diarization_enabled: 是否启用说话人分离
        speaker_count: 说话人数量参考值
        language_hints: 语言提示列表
        channel_id: 音轨索引列表
        vocabulary_id: 热词 ID

    Returns:
        完整转写结果 dict
    """
    task_id = submit_task(
        audio_url=audio_url,
        diarization_enabled=diarization_enabled,
        speaker_count=speaker_count,
        language_hints=language_hints,
        channel_id=channel_id,
        vocabulary_id=vocabulary_id,
    )
    transcription_url = wait_task(task_id)
    return download_result(transcription_url)

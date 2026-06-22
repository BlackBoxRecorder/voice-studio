"""声音复刻服务

基于 dashscope.audio.tts_v2.VoiceEnrollmentService，提供音色创建、
查询、列表、更新和删除功能。
"""

import logging
from typing import Optional

from dashscope.audio.tts_v2 import VoiceEnrollmentService

logger = logging.getLogger(__name__)


# ---- Voice Enrollment API ----


def create_voice(
    target_model: str,
    prefix: str,
    url: str,
) -> tuple[str, str]:
    """创建自定义音色（提交复刻任务）。

    Args:
        target_model: 目标模型，如 cosyvoice-v3-plus
        prefix: 音色名称前缀
        url: 参考音频的公网 URL

    Returns:
        tuple: (request_id, voice_id)
    """
    service = VoiceEnrollmentService()
    voice_id = service.create_voice(
        target_model=target_model,
        prefix=prefix,
        url=url,
    )
    return service.get_last_request_id(), voice_id


def list_voices(
    prefix: Optional[str] = None,
    page_index: int = 0,
    page_size: int = 20,
) -> tuple[str, list]:
    """查询音色列表。

    Args:
        prefix: 音色前缀过滤
        page_index: 页码（从 0 开始）
        page_size: 每页数量

    Returns:
        tuple: (request_id, voices)
    """
    service = VoiceEnrollmentService()
    voices = service.list_voices(
        prefix=prefix,
        page_index=page_index,
        page_size=page_size,
    )
    return service.get_last_request_id(), voices


def query_voice(voice_id: str) -> tuple[str, dict]:
    """查询特定音色详情。

    Args:
        voice_id: 音色 ID

    Returns:
        tuple: (request_id, voice_details)
    """
    service = VoiceEnrollmentService()
    voice_details = service.query_voice(voice_id=voice_id)
    return service.get_last_request_id(), voice_details


def update_voice(voice_id: str, url: str) -> str:
    """更新音色（重新提交参考音频）。

    Args:
        voice_id: 音色 ID
        url: 新参考音频的公网 URL

    Returns:
        request_id
    """
    service = VoiceEnrollmentService()
    service.update_voice(voice_id=voice_id, url=url)
    return service.get_last_request_id()


def delete_voice(voice_id: str) -> str:
    """删除音色。

    Args:
        voice_id: 音色 ID

    Returns:
        request_id
    """
    service = VoiceEnrollmentService()
    service.delete_voice(voice_id=voice_id)
    return service.get_last_request_id()

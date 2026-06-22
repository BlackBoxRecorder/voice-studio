"""声音克隆 CRUD 路由"""

import logging
from typing import Optional

from fastapi import APIRouter
from fastapi.responses import JSONResponse

from app.models import CreateVoiceRequest, UpdateVoiceRequest
from app.utils import handle_exceptions
from app.services.dashscope import voice_enroll as ve

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/voice-enroll", tags=["voice-enroll"])


@router.post("/")
@handle_exceptions("Voice creation")
def create_voice(request: CreateVoiceRequest):
    """创建自定义音色

    Args:
        request: 创建请求，包含 target_model(目标模型), prefix(前缀), audio_url(音频URL)

    Returns:
        包含 request_id, voice_id, status 的 JSON 响应
    """
    request_id, voice_id = ve.create_voice(
        target_model=request.target_model,
        prefix=request.prefix,
        url=request.audio_url,
    )
    return JSONResponse(
        content={
            "request_id": request_id,
            "voice_id": voice_id,
            "status": "submitted",
        }
    )


@router.get("/")
@handle_exceptions("Listing voices")
def list_voices(prefix: Optional[str] = None, page_index: int = 0, page_size: int = 20):
    """查询音色列表

    Args:
        prefix: 音色前缀过滤
        page_index: 页码（从0开始）
        page_size: 每页数量

    Returns:
        包含 request_id, voices 的 JSON 响应
    """
    request_id, voices = ve.list_voices(
        prefix=prefix, page_index=page_index, page_size=page_size
    )
    return JSONResponse(content={"request_id": request_id, "voices": voices})


@router.get("/{voice_id}")
@handle_exceptions("Querying voice")
def query_voice(voice_id: str):
    """查询特定音色详情

    Args:
        voice_id: 音色ID

    Returns:
        包含 request_id, voice_details 的 JSON 响应
    """
    request_id, voice_details = ve.query_voice(voice_id=voice_id)
    return JSONResponse(
        content={
            "request_id": request_id,
            "voice_details": voice_details,
        }
    )


# 音色克隆终态 → usePolling 状态映射
_STATUS_MAP = {
    "OK": "SUCCEEDED",
    "UNDEPLOYED": "FAILED",
    "FAILED": "FAILED",
}


@router.get("/{voice_id}/status")
@handle_exceptions("Querying voice status")
def get_voice_status(voice_id: str):
    """单次查询音色克隆状态（前端轮询驱动）

    Args:
        voice_id: 音色ID

    Returns:
        包含 status(SUCCEEDED/FAILED/PENDING), voice_id, raw_status 的 JSON 响应
    """
    _, voice_info = ve.query_voice(voice_id=voice_id)
    raw_status = voice_info.get("status", "")
    return JSONResponse(
        content={
            "status": _STATUS_MAP.get(raw_status, "PENDING"),
            "voice_id": voice_id,
            "raw_status": raw_status,
        }
    )


@router.put("/{voice_id}")
@handle_exceptions("Updating voice")
def update_voice(voice_id: str, request: UpdateVoiceRequest):
    """更新音色

    Args:
        voice_id: 音色ID
        request: 更新请求，包含 audio_url(新音频URL)

    Returns:
        包含 request_id, status 的 JSON 响应
    """
    request_id = ve.update_voice(voice_id=voice_id, url=request.audio_url)
    return JSONResponse(content={"request_id": request_id, "status": "updated"})


@router.delete("/{voice_id}")
@handle_exceptions("Deleting voice")
def delete_voice(voice_id: str):
    """删除音色

    Args:
        voice_id: 音色ID

    Returns:
        包含 request_id, status 的 JSON 响应
    """
    request_id = ve.delete_voice(voice_id=voice_id)
    return JSONResponse(content={"request_id": request_id, "status": "deleted"})

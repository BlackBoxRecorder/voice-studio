"""声音克隆 CRUD 路由"""

import asyncio
import logging
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

import dashscope
from dashscope.audio.tts_v2 import VoiceEnrollmentService

from app.config import DASHSCOPE_API_KEY, VOICE_ENROLL_MAX_ATTEMPTS, VOICE_ENROLL_POLL_INTERVAL
from app.models import CreateVoiceRequest, UpdateVoiceRequest
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/voice-enroll", tags=["voice-enroll"])

dashscope.api_key = DASHSCOPE_API_KEY


@router.post("/")
@handle_exceptions("Voice creation")
def create_voice(request: CreateVoiceRequest):
    """创建自定义音色
    
    Args:
        request: 创建请求，包含 target_model(目标模型), prefix(前缀), audio_url(音频URL)
    
    Returns:
        包含 request_id, voice_id, status 的 JSON 响应
    """
    service = VoiceEnrollmentService()
    voice_id = service.create_voice(
        target_model=request.target_model,
        prefix=request.prefix,
        url=request.audio_url,
    )
    return JSONResponse(
        content={
            "request_id": service.get_last_request_id(),
            "voice_id": voice_id,
            "status": "submitted",
        }
    )


@router.get("/")
@handle_exceptions("Listing voices")
def list_voices(
    prefix: Optional[str] = None, page_index: int = 0, page_size: int = 20
):
    """查询音色列表
    
    Args:
        prefix: 音色前缀过滤
        page_index: 页码（从0开始）
        page_size: 每页数量
    
    Returns:
        包含 request_id, voices 的 JSON 响应
    """
    service = VoiceEnrollmentService()
    voices = service.list_voices(
        prefix=prefix, page_index=page_index, page_size=page_size
    )
    return JSONResponse(
        content={"request_id": service.get_last_request_id(), "voices": voices}
    )


@router.get("/{voice_id}")
@handle_exceptions("Querying voice")
def query_voice(voice_id: str):
    """查询特定音色详情
    
    Args:
        voice_id: 音色ID
    
    Returns:
        包含 request_id, voice_details 的 JSON 响应
    """
    service = VoiceEnrollmentService()
    voice_details = service.query_voice(voice_id=voice_id)
    return JSONResponse(
        content={
            "request_id": service.get_last_request_id(),
            "voice_details": voice_details,
        }
    )


# 音色克隆终端状态集合
FINAL_STATES = {"OK", "UNDEPLOYED", "FAILED"}


@router.get("/{voice_id}/poll-status")
@handle_exceptions("Polling voice status")
async def poll_voice_status(voice_id: str):
    """音色克隆状态轮询
    
    Args:
        voice_id: 音色ID
    
    Returns:
        包含 status, message, voice_id, final_status, attempts 的 JSON 响应
    """
    service = VoiceEnrollmentService()

    for attempt in range(VOICE_ENROLL_MAX_ATTEMPTS):
        try:
            voice_info = service.query_voice(voice_id=voice_id)
            status = voice_info.get("status")

            if status == "OK":
                return JSONResponse(
                    content={
                        "status": "completed",
                        "message": "Voice is ready for synthesis.",
                        "voice_id": voice_id,
                        "final_status": status,
                        "attempts": attempt + 1,
                    }
                )
            elif status in FINAL_STATES:
                # UNDEPLOYED 或 FAILED
                return JSONResponse(
                    content={
                        "status": "failed",
                        "message": f"Voice processing failed with status: {status}. Please check audio quality or contact support.",
                        "voice_id": voice_id,
                        "final_status": status,
                        "attempts": attempt + 1,
                    }
                )
            else:
                if attempt < VOICE_ENROLL_MAX_ATTEMPTS - 1:
                    await asyncio.sleep(VOICE_ENROLL_POLL_INTERVAL)
                else:
                    return JSONResponse(
                        content={
                            "status": "timeout",
                            "message": "Polling timed out. The voice is not ready after several attempts.",
                            "voice_id": voice_id,
                            "final_status": status,
                            "attempts": attempt + 1,
                        }
                    )
        except HTTPException:
            raise
        except Exception as e:
            logger.warning(f"Voice status polling attempt {attempt + 1} failed: {e}")
            if attempt < VOICE_ENROLL_MAX_ATTEMPTS - 1:
                await asyncio.sleep(VOICE_ENROLL_POLL_INTERVAL)
            else:
                return JSONResponse(
                    content={
                        "status": "error",
                        "message": f"Error during status polling: {str(e)}",
                        "voice_id": voice_id,
                        "attempts": attempt + 1,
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
    service = VoiceEnrollmentService()
    service.update_voice(voice_id=voice_id, url=request.audio_url)
    return JSONResponse(
        content={"request_id": service.get_last_request_id(), "status": "updated"}
    )


@router.delete("/{voice_id}")
@handle_exceptions("Deleting voice")
def delete_voice(voice_id: str):
    """删除音色
    
    Args:
        voice_id: 音色ID
    
    Returns:
        包含 request_id, status 的 JSON 响应
    """
    service = VoiceEnrollmentService()
    service.delete_voice(voice_id=voice_id)
    return JSONResponse(
        content={"request_id": service.get_last_request_id(), "status": "deleted"}
    )

"""声音克隆 CRUD 路由"""

import asyncio
import logging
from typing import Optional

from fastapi import APIRouter, HTTPException
from fastapi.responses import JSONResponse

import dashscope
from dashscope.audio.tts_v2 import VoiceEnrollmentService

from app.config import DASHSCOPE_API_KEY
from app.models import CreateVoiceRequest, UpdateVoiceRequest

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api/voice-enroll", tags=["voice-enroll"])

dashscope.api_key = DASHSCOPE_API_KEY


@router.post("/")
def create_voice(request: CreateVoiceRequest):
    """创建自定义音色"""
    try:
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
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Voice creation failed: {str(e)}")


@router.get("/")
def list_voices(
    prefix: Optional[str] = None, page_index: int = 0, page_size: int = 20
):
    """查询音色列表"""
    try:
        service = VoiceEnrollmentService()
        voices = service.list_voices(
            prefix=prefix, page_index=page_index, page_size=page_size
        )
        return JSONResponse(
            content={"request_id": service.get_last_request_id(), "voices": voices}
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Listing voices failed: {str(e)}"
        )


@router.get("/{voice_id}")
def query_voice(voice_id: str):
    """查询特定音色详情"""
    try:
        service = VoiceEnrollmentService()
        voice_details = service.query_voice(voice_id=voice_id)
        return JSONResponse(
            content={
                "request_id": service.get_last_request_id(),
                "voice_details": voice_details,
            }
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Querying voice failed: {str(e)}"
        )


@router.get("/{voice_id}/poll-status")
async def poll_voice_status(voice_id: str):
    """音色克隆状态轮询"""
    try:
        service = VoiceEnrollmentService()
        max_attempts = 20
        poll_interval = 5

        for attempt in range(max_attempts):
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
                elif status == "UNDEPLOYED":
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
                    if attempt < max_attempts - 1:
                        await asyncio.sleep(poll_interval)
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
            except Exception as e:
                if attempt < max_attempts - 1:
                    await asyncio.sleep(poll_interval)
                else:
                    return JSONResponse(
                        content={
                            "status": "error",
                            "message": f"Error during status polling: {str(e)}",
                            "voice_id": voice_id,
                            "attempts": attempt + 1,
                        }
                    )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Polling voice status failed: {str(e)}"
        )


@router.put("/{voice_id}")
def update_voice(voice_id: str, request: UpdateVoiceRequest):
    """更新音色"""
    try:
        service = VoiceEnrollmentService()
        service.update_voice(voice_id=voice_id, url=request.audio_url)
        return JSONResponse(
            content={"request_id": service.get_last_request_id(), "status": "updated"}
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Updating voice failed: {str(e)}"
        )


@router.delete("/{voice_id}")
def delete_voice(voice_id: str):
    """删除音色"""
    try:
        service = VoiceEnrollmentService()
        service.delete_voice(voice_id=voice_id)
        return JSONResponse(
            content={"request_id": service.get_last_request_id(), "status": "deleted"}
        )
    except Exception as e:
        raise HTTPException(
            status_code=500, detail=f"Deleting voice failed: {str(e)}"
        )

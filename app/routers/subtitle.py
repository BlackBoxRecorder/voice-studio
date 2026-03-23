"""字幕生成路由 - SRT 文件生成 API"""

import logging
from urllib.parse import quote

from fastapi import APIRouter, HTTPException
from fastapi.responses import Response

from app.models import GenerateSrtRequest
from app.services.srt_generator import generate_srt

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["subtitle"])


@router.post("/subtitle/generate-srt")
async def generate_srt_file(request: GenerateSrtRequest):
    """根据转写结果生成 SRT 字幕文件"""
    try:
        srt_content = generate_srt(request.transcription, text_lines=request.text_lines)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Subtitle] SRT 生成失败: {e}")
        raise HTTPException(status_code=500, detail=f"SRT 生成失败: {str(e)}")

    filename = request.filename or "subtitle.srt"
    if not filename.endswith(".srt"):
        filename += ".srt"

    # UTF-8 BOM + 内容，确保 Windows 播放器正确显示中文
    bom = b"\xef\xbb\xbf"
    content_bytes = bom + srt_content.encode("utf-8")

    encoded_filename = quote(filename)

    return Response(
        content=content_bytes,
        media_type="text/plain; charset=utf-8",
        headers={
            "Content-Disposition": f"attachment; filename*=UTF-8''{encoded_filename}",
        },
    )

@router.post("/subtitle/preview")
async def srt_preview(request: GenerateSrtRequest):
    """根据转写结果生成 SRT 字幕文件"""
    try:
        srt_content = generate_srt(request.transcription, text_lines=request.text_lines)
        return Response(
            content=srt_content,
            media_type="text/plain; charset=utf-8"
        )
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e))
    except Exception as e:
        logger.error(f"[Subtitle] SRT 生成失败: {e}")
        raise HTTPException(status_code=500, detail=f"SRT 生成失败: {str(e)}")


    

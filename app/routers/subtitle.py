"""字幕生成路由 - SRT 文件生成 API"""

import logging
from urllib.parse import quote

from fastapi import APIRouter
from fastapi.responses import Response

from app.models import GenerateSrtRequest
from app.services.srt_generator import generate_srt
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["subtitle"])


@router.post("/subtitle/generate-srt")
@handle_exceptions("SRT 生成")
async def generate_srt_file(request: GenerateSrtRequest):
    """根据转写结果生成 SRT 字幕文件
    
    Args:
        request: 生成请求，包含 transcription(转写结果), text_lines(文本行), filename(文件名)
    
    Returns:
        SRT 文件下载响应，带 UTF-8 BOM 确保 Windows 兼容
    """
    srt_content = generate_srt(request.transcription, text_lines=request.text_lines)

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
@handle_exceptions("SRT 预览")
async def srt_preview(request: GenerateSrtRequest):
    """根据转写结果预览 SRT 字幕内容
    
    Args:
        request: 生成请求，包含 transcription(转写结果), text_lines(文本行)
    
    Returns:
        SRT 格式的纯文本响应
    """
    srt_content = generate_srt(request.transcription, text_lines=request.text_lines)
    return Response(
        content=srt_content,
        media_type="text/plain; charset=utf-8"
    )
"""OSS 文件上传路由"""

import logging
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

from app.services.oss_service import upload_to_oss
from app.config import ALLOWED_AUDIO_EXTENSIONS, MAX_UPLOAD_SIZE
from app.utils import handle_exceptions

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["upload"])


@router.post("/upload/")
@handle_exceptions("OSS Upload")
async def upload_file(file: UploadFile = File(...)):
    """上传文件至阿里云 OSS 并返回临时访问 URL
    
    Args:
        file: 上传的音频文件
    
    Returns:
        包含 status, url, filename 的 JSON 响应
    
    Raises:
        HTTPException: 文件格式不支持时返回 400
    """
    file_extension = Path(file.filename or "").suffix.lower()
    if file_extension not in ALLOWED_AUDIO_EXTENSIONS:
        raise HTTPException(
            status_code=400,
            detail=f"不支持的文件格式: {file_extension}。支持的格式: {', '.join(ALLOWED_AUDIO_EXTENSIONS)}"
        )

    content = await file.read()
    if len(content) > MAX_UPLOAD_SIZE:
        raise HTTPException(
            status_code=413,
            detail=f"文件过大，最大允许 {MAX_UPLOAD_SIZE // (1024*1024)}MB"
        )
    file_url = upload_to_oss(content, file_extension)

    return JSONResponse(
        content={"status": "success", "url": file_url, "filename": file.filename}
    )

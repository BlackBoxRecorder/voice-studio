"""OSS 文件上传路由"""

import logging
from pathlib import Path

from fastapi import APIRouter, UploadFile, File, HTTPException
from fastapi.responses import JSONResponse

from app.services.oss_service import upload_to_oss

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["upload"])


@router.post("/upload/")
async def upload_file(file: UploadFile = File(...)):
    """上传文件至阿里云 OSS 并返回临时访问 URL"""
    try:
        file_extension = Path(file.filename or "").suffix
        content = await file.read()
        file_url = upload_to_oss(content, file_extension)

        return JSONResponse(
            content={"status": "success", "url": file_url, "filename": file.filename}
        )
    except RuntimeError as e:
        raise HTTPException(status_code=500, detail=str(e))
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"OSS Upload failed: {str(e)}")

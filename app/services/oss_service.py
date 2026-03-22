"""OSS 文件上传服务"""

import uuid
import logging
from pathlib import Path

import oss2

from app.config import OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET, OSS_ENDPOINT, OSS_BUCKET_NAME

logger = logging.getLogger(__name__)

bucket = None

if all([OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET, OSS_ENDPOINT, OSS_BUCKET_NAME]):
    auth = oss2.Auth(OSS_ACCESS_KEY_ID, OSS_ACCESS_KEY_SECRET)
    bucket = oss2.Bucket(auth, OSS_ENDPOINT, OSS_BUCKET_NAME)
    logger.info("OSS configured successfully")
else:
    logger.warning("OSS environment variables not fully set. Upload to OSS will fail.")


def upload_to_oss(content: bytes, extension: str) -> str:
    """上传文件到 OSS 并返回临时访问 URL"""
    if not bucket:
        raise RuntimeError("OSS is not configured.")

    filename = f"{uuid.uuid4().hex}{extension}"
    bucket.put_object(filename, content)
    file_url = bucket.sign_url("GET", filename, 3600)
    return file_url

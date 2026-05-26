"""字幕对齐路由 - 使用 302.AI 强制对齐 API 生成精确时间戳字幕"""

import os
import logging
import traceback

from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse

from app.config import ALIGNMENT_API_KEY, MAX_UPLOAD_SIZE
from app.models import AlignSrtResponse
from app.services.srt_generator import generate_srt_from_alignment
from app.services.alignment_service import (
    align_audio_with_text,
    extract_segments,
    segment_by_lines,
)

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["subtitle"])

# 仅允许 mp3 格式
ALLOWED_AUDIO_EXTENSION = ".mp3"


def _error_response(error: str) -> JSONResponse:
    """统一错误响应"""
    return JSONResponse(
        content=AlignSrtResponse(success=False, error=error).model_dump()
    )


@router.post("/subtitle/align")
async def subtitle_align(
    audio: UploadFile = File(...),
    text_lines: str = Form(...),
):
    """使用 302.AI 强制对齐 API 生成字幕（推荐方式，时间戳更精准）

    跳过 ASR 识别步骤，直接将正确文案与音频做强制对齐，
    获取精确的词级/句级时间戳后生成 SRT 字幕。

    Args:
        audio: 音频文件（仅支持 .mp3）
        text_lines: 文案文本，多行用 \\n 分隔，每行对应一条字幕

    Returns:
        JSON: { success, srt_content, segments, error }
    """
    # ---- 尽早检查关键配置 ----
    if not ALIGNMENT_API_KEY:
        return _error_response("未配置 API_KEY_302AI，字幕对齐功能不可用")

    # ---- 校验音频文件类型 ----
    if not audio.filename:
        return _error_response("未提供音频文件")

    ext = os.path.splitext(audio.filename)[1].lower()
    if ext != ALLOWED_AUDIO_EXTENSION:
        return _error_response(
            f"不支持的音频格式: {ext}，仅支持 {ALLOWED_AUDIO_EXTENSION}"
        )

    # ---- 解析文本行 ----
    lines = [line.strip() for line in text_lines.split("\n") if line.strip()]
    if not lines:
        return _error_response("文案文本不能为空")

    # ---- 读取并校验文件大小 ----
    audio_data = await audio.read()
    if not audio_data:
        return _error_response("音频文件为空")
    if len(audio_data) > MAX_UPLOAD_SIZE:
        return _error_response(
            f"音频文件大小 ({len(audio_data) / 1024 / 1024:.1f}MB) "
            f"超过限制 ({MAX_UPLOAD_SIZE / 1024 / 1024:.0f}MB)"
        )

    mime_type = "audio/mpeg"  # mp3 的 MIME 类型

    # 将 text_lines 拼接为完整参考文本供对齐引擎使用
    reference_text = " ".join(lines)
    logger.info(
        f"[Subtitle] 开始强制对齐: file={audio.filename}, "
        f"lines={len(lines)}, chars={len(reference_text)}"
    )

    try:
        # 调用 302.AI 对齐 API
        alignment_result = await align_audio_with_text(
            audio_data=audio_data,
            filename=audio.filename,
            reference_text=reference_text,
            mime_type=mime_type,
        )

        if not alignment_result:
            return _error_response(
                "强制对齐API调用失败，请检查 API_KEY_302AI 配置或网络连接"
            )

        # 提取对齐片段
        segments = extract_segments(alignment_result)

        # 当 API 返回的片段数远少于文本行数（如只有 1 段覆盖整个音频），
        # 利用词级时间戳 + 用户提交的文本行重新分段
        if segments and len(segments) < len(lines):
            words = alignment_result.get("words", [])
            if words and len(words) >= len(lines):
                logger.info(
                    f"[Subtitle] 片段数({len(segments)})少于文本行数({len(lines)})，"
                    f"切换为词级时间戳 + 文本行分段模式"
                )
                segments = segment_by_lines(lines, words)

        if not segments:
            return _error_response("对齐结果中无有效片段")

        # 生成 SRT
        srt_content = generate_srt_from_alignment(segments)

        logger.info(
            f"[Subtitle] 对齐字幕生成完成: segments={len(segments)}, "
            f"srt_chars={len(srt_content)}"
        )

        return JSONResponse(
            content=AlignSrtResponse(
                success=True,
                srt_content=srt_content,
                segments=segments,
            ).model_dump()
        )
    except Exception:
        logger.error(
            f"[Subtitle] 对齐过程异常:\n{traceback.format_exc()}"
        )
        return _error_response("对齐过程发生内部错误，请稍后重试")

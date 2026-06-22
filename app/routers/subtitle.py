"""字幕生成路由 — 基于 DashScope Fun-ASR 异步转写生成 SRT 字幕"""

import asyncio
import os
import logging
import traceback

from fastapi import APIRouter, UploadFile, File, Form
from fastapi.responses import JSONResponse

from app.config import DASHSCOPE_API_KEY, MAX_UPLOAD_SIZE, ALLOWED_AUDIO_EXTENSIONS
from app.models import AlignSrtResponse
from app.services.srt_generator import generate_srt_from_funasr
from app.services.dashscope import fun_asr
from app.services.oss_service import upload_to_oss

logger = logging.getLogger(__name__)
router = APIRouter(prefix="/api", tags=["subtitle"])


def _error_response(error: str) -> JSONResponse:
    """统一错误响应"""
    return JSONResponse(
        content=AlignSrtResponse(success=False, error=error).model_dump()
    )


@router.post("/subtitle/align")
async def subtitle_align(
    audio: UploadFile = File(...),
    text_lines: str = Form(""),
    diarization: bool = Form(False),
    merge_speaker: bool = Form(False),
    speaker_first: str = Form(""),
    speaker_second: str = Form(""),
):
    """使用 Fun-ASR 异步转写生成字幕

    将音频文件上传到 OSS，通过 DashScope Fun-ASR 异步转写获取时间戳。
    - 无参考文本：直接提取 sentence 组装 SRT，可选说话人分离 + 合并
    - 有参考文本：用 word 时间戳 + 模糊匹配对齐用户文本行（说话人分离自动禁用）

    Args:
        audio: 音频文件（支持 mp3/wav/m4a/ogg/aac/flac/webm）
        text_lines: 参考文案文本，多行用 \\n 分隔，每行对应一条字幕（可选）
        diarization: 是否启用说话人分离（有参考文本时自动禁用）
        merge_speaker: 是否合并同一说话人连续句子（仅无参考文本 + diarization 时生效）
        speaker_first: 说话人 1 的名称（可选）
        speaker_second: 说话人 2 的名称（可选）

    Returns:
        JSON: { success, srt_content, segments, plain_text, error }
    """
    # ---- 校验 DASHSCOPE_API_KEY ----
    if not DASHSCOPE_API_KEY:
        return _error_response("未配置 DASHSCOPE_API_KEY，字幕生成功能不可用")

    # ---- 校验音频文件 ----
    if not audio.filename:
        return _error_response("未提供音频文件")

    ext = os.path.splitext(audio.filename)[1].lower()
    if ext not in ALLOWED_AUDIO_EXTENSIONS:
        return _error_response(
            f"不支持的音频格式: {ext}，"
            f"支持: {', '.join(sorted(ALLOWED_AUDIO_EXTENSIONS))}"
        )

    # ---- 读取并校验文件大小 ----
    audio_data = await audio.read()
    if not audio_data:
        return _error_response("音频文件为空")
    if len(audio_data) > MAX_UPLOAD_SIZE:
        return _error_response(
            f"音频文件大小 ({len(audio_data) / 1024 / 1024:.1f}MB) "
            f"超过限制 ({MAX_UPLOAD_SIZE / 1024 / 1024:.0f}MB)"
        )

    # ---- 解析文本行（可选） ----
    lines: list[str] | None = None
    if text_lines.strip():
        lines = [line.strip() for line in text_lines.split("\n") if line.strip()]
        if not lines:
            lines = None

    logger.info(
        f"[Subtitle] 开始字幕生成: file={audio.filename}, "
        f"lines={len(lines) if lines else 0}, diarization={diarization}, "
        f"merge_speaker={merge_speaker}"
    )

    # ---- 冲突检测：有参考文本时禁用说话人分离 ----
    if lines and diarization:
        logger.warning("[Subtitle] 参考文本与说话人分离同时启用，已自动禁用说话人分离")
        diarization = False
        merge_speaker = False

    try:
        # ---- 1. 上传音频到 OSS 获取公网 URL ----
        try:
            audio_url = await asyncio.to_thread(upload_to_oss, audio_data, ext)
        except RuntimeError as e:
            return _error_response(f"OSS 上传失败，请检查 OSS 配置: {e}")

        logger.info(f"[Subtitle] 音频已上传到 OSS: {audio_url[:80]}...")

        # ---- 2. 提交 Fun-ASR 转写任务 ----
        try:
            task_id = await asyncio.to_thread(
                fun_asr.submit_task, audio_url, diarization_enabled=diarization
            )
        except RuntimeError as e:
            return _error_response(f"Fun-ASR 任务提交失败: {e}")

        # ---- 3. 等待转写完成 ----
        try:
            transcription_url = await asyncio.to_thread(fun_asr.wait_task, task_id)
        except RuntimeError as e:
            return _error_response(f"Fun-ASR 转写失败: {e}")

        # ---- 4. 下载转写结果 ----
        try:
            result_data = await asyncio.to_thread(
                fun_asr.download_result, transcription_url
            )
        except Exception as e:
            logger.error(f"[Subtitle] 下载转写结果失败: {e}")
            return _error_response(f"下载转写结果失败: {e}")

        # ---- 5. 生成 SRT ----
        srt_content, segments, warnings = generate_srt_from_funasr(
            result=result_data,
            text_lines=lines,
            diarization=diarization,
            merge_speaker=merge_speaker,
            speaker_first=speaker_first.strip() or None,
            speaker_second=speaker_second.strip() or None,
        )

        if not srt_content:
            return _error_response("转写结果中无有效内容，请检查音频是否包含语音")

        # ---- 6. 提取纯文本 ----
        plain_text = (
            "\n".join(seg["text"] for seg in segments if seg.get("text"))
            if segments
            else None
        )

        logger.info(
            f"[Subtitle] 字幕生成完成: segments={len(segments)}, "
            f"srt_chars={len(srt_content)}"
        )

        return JSONResponse(
            content=AlignSrtResponse(
                success=True,
                srt_content=srt_content,
                plain_text=plain_text,
                segments=segments,
                warnings=warnings or None,
            ).model_dump()
        )

    except Exception:
        logger.error(f"[Subtitle] 字幕生成过程异常:\n{traceback.format_exc()}")
        return _error_response("字幕生成发生内部错误，请稍后重试")

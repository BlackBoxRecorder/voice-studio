"""SRT 字幕生成服务 - 从 302.AI 对齐片段生成标准 SRT 格式"""

import logging

from app.config import SRT_FALLBACK_DURATION_MS

logger = logging.getLogger(__name__)


def _segments_to_srt(segments: list[dict]) -> str:
    """将片段列表格式化为 SRT 字符串。"""
    lines = []
    for i, seg in enumerate(segments, start=1):
        start_ts = _format_srt_timestamp(seg["begin_time"])
        end_ts = _format_srt_timestamp(seg["end_time"])
        lines.append(f"{i}")
        lines.append(f"{start_ts} --> {end_ts}")
        lines.append(seg["text"])
        lines.append("")
    return "\n".join(lines)


def generate_srt_from_alignment(segments: list[dict]) -> str:
    """从强制对齐片段列表生成 SRT 字幕字符串。

    这是对齐路径的专用方法，时间戳来自强制对齐引擎，精度高。
    仅做基本的后处理校验（单调性、合理性）。

    Args:
        segments: 对齐片段列表，每项含 begin_time(int ms), end_time(int ms), text(str)

    Returns:
        标准 SRT 格式字符串
    """
    if not segments:
        logger.warning("[SRT] 对齐片段为空")
        return ""

    # 创建副本避免修改原始数据
    segments = [dict(seg) for seg in segments]

    # 后处理：确保时间单调递增且 end > begin
    for i, seg in enumerate(segments):
        if seg["end_time"] <= seg["begin_time"]:
            seg["end_time"] = seg["begin_time"] + SRT_FALLBACK_DURATION_MS
        if i > 0 and seg["begin_time"] < segments[i - 1]["end_time"]:
            seg["begin_time"] = segments[i - 1]["end_time"]
            if seg["end_time"] <= seg["begin_time"]:
                seg["end_time"] = seg["begin_time"] + SRT_FALLBACK_DURATION_MS

    return _segments_to_srt(segments)


def _format_srt_timestamp(ms: int) -> str:
    """毫秒转 SRT 时间格式 HH:MM:SS,mmm"""
    if ms < 0:
        ms = 0
    hours = ms // 3600000
    minutes = (ms % 3600000) // 60000
    seconds = (ms % 60000) // 1000
    milliseconds = ms % 1000
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{milliseconds:03d}"

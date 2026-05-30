"""SRT 字幕文件解析服务

解析标准 SRT 格式的字幕文件，提取时间戳和文本内容，
用于后续的 TTS 语音合成。
"""

import re
import logging
from dataclasses import dataclass

logger = logging.getLogger(__name__)

# SRT 时间戳格式: 00:00:01,000 --> 00:00:03,500
TIMESTAMP_PATTERN = re.compile(
    r"(\d{2}):(\d{2}):(\d{2}),(\d{3})\s*-->\s*(\d{2}):(\d{2}):(\d{2}),(\d{3})"
)


@dataclass
class SrtSegment:
    """SRT 字幕片段"""

    index: int  # 序号
    start_ms: int  # 开始时间（毫秒）
    end_ms: int  # 结束时间（毫秒）
    text: str  # 文本内容


def _parse_timestamp(hours: str, minutes: str, seconds: str, milliseconds: str) -> int:
    """将时间戳组件转换为毫秒"""
    return (
        int(hours) * 3600000
        + int(minutes) * 60000
        + int(seconds) * 1000
        + int(milliseconds)
    )


def parse_srt(content: str) -> list[SrtSegment]:
    """解析 SRT 文件内容，返回片段列表

    Args:
        content: SRT 文件的文本内容

    Returns:
        SrtSegment 列表，按时间顺序排列

    Raises:
        ValueError: 当 SRT 格式无效时
    """
    if not content or not content.strip():
        raise ValueError("SRT 文件内容为空")

    segments: list[SrtSegment] = []

    # 按空行分割为多个块
    blocks = re.split(r"\n\s*\n", content.strip())

    for block in blocks:
        block = block.strip()
        if not block:
            continue

        lines = block.split("\n")
        if len(lines) < 3:
            logger.warning(f"[SRT] 跳过格式不完整的块: {block[:50]}...")
            continue

        # 第一行：序号
        try:
            index = int(lines[0].strip())
        except ValueError:
            logger.warning(f"[SRT] 无效的序号: {lines[0]}")
            continue

        # 第二行：时间戳
        timestamp_match = TIMESTAMP_PATTERN.match(lines[1].strip())
        if not timestamp_match:
            logger.warning(f"[SRT] 无效的时间戳格式: {lines[1]}")
            continue

        start_ms = _parse_timestamp(*timestamp_match.groups()[:4])
        end_ms = _parse_timestamp(*timestamp_match.groups()[4:])

        # 验证时间顺序
        if start_ms >= end_ms:
            logger.warning(f"[SRT] 时间戳顺序错误: start={start_ms} >= end={end_ms}")
            continue

        # 后续行：文本内容
        text = "\n".join(lines[2:]).strip()
        if not text:
            logger.warning(f"[SRT] 片段 {index} 文本为空，跳过")
            continue

        segments.append(
            SrtSegment(
                index=index,
                start_ms=start_ms,
                end_ms=end_ms,
                text=text,
            )
        )

    if not segments:
        raise ValueError("SRT 文件中未找到有效的字幕片段")

    # 按开始时间排序
    segments.sort(key=lambda s: s.start_ms)

    # 验证相邻片段的时间顺序
    for i in range(1, len(segments)):
        if segments[i].start_ms < segments[i - 1].end_ms:
            logger.warning(
                f"[SRT] 片段 {segments[i].index} 开始时间 "
                f"({segments[i].start_ms}ms) 小于前一片段结束时间 "
                f"({segments[i - 1].end_ms}ms)，已自动调整"
            )
            segments[i].start_ms = segments[i - 1].end_ms
            if segments[i].start_ms >= segments[i].end_ms:
                segments[i].end_ms = segments[i].start_ms + 1000

    logger.info(f"[SRT] 解析完成: {len(segments)} 个片段")
    return segments

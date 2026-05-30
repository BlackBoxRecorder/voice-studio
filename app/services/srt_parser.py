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


def validate_srt(content: str) -> None:
    """验证 SRT 文件内容的格式完整性

    Args:
        content: SRT 文件的文本内容

    Raises:
        ValueError: 当 SRT 格式无效时，包含具体问题描述
    """
    if not content or not content.strip():
        raise ValueError("SRT 文件内容为空")

    # 按空行分割为多个块
    blocks = re.split(r"\n\s*\n", content.strip())
    if not blocks:
        raise ValueError("SRT 文件中未找到任何字幕块")

    # 存储每个块的结束时间，用于检查相邻块时间顺序
    previous_end_ms = -1

    for block_index, block in enumerate(blocks, start=1):
        block = block.strip()
        if not block:
            raise ValueError(f"SRT格式错误：第{block_index}块为空块")

        lines = block.split("\n")
        if len(lines) < 3:
            raise ValueError(
                f"SRT格式错误：第{block_index}块格式不完整，至少需要3行（序号、时间戳、文本）"
            )

        # 检查第一行：序号
        index_line = lines[0].strip()
        try:
            int(index_line)
        except ValueError:
            raise ValueError(f"SRT格式错误：第{block_index}块序号无效 '{index_line}'")

        # 检查第二行：时间戳
        timestamp_line = lines[1].strip()
        timestamp_match = TIMESTAMP_PATTERN.match(timestamp_line)
        if not timestamp_match:
            raise ValueError(
                f"SRT格式错误：第{block_index}块时间戳格式无效 '{timestamp_line}'"
            )

        # 解析时间戳并检查顺序
        start_ms = _parse_timestamp(*timestamp_match.groups()[:4])
        end_ms = _parse_timestamp(*timestamp_match.groups()[4:])
        if start_ms >= end_ms:
            raise ValueError(
                f"SRT格式错误：第{block_index}块开始时间({start_ms}ms)大于等于结束时间({end_ms}ms)"
            )

        # 检查文本内容
        text = "\n".join(lines[2:]).strip()
        if not text:
            raise ValueError(f"SRT格式错误：第{block_index}块文本内容为空")

        # 检查相邻块时间顺序
        if previous_end_ms != -1 and start_ms < previous_end_ms:
            raise ValueError(
                f"SRT格式错误：第{block_index}块开始时间({start_ms}ms)小于前一块结束时间({previous_end_ms}ms)"
            )

        previous_end_ms = end_ms


def parse_srt(content: str) -> list[SrtSegment]:
    """解析 SRT 文件内容，返回片段列表

    Args:
        content: SRT 文件的文本内容

    Returns:
        SrtSegment 列表，按时间顺序排列

    Raises:
        ValueError: 当 SRT 格式无效时
    """
    # 首先验证整个 SRT 内容的格式完整性
    validate_srt(content)

    segments: list[SrtSegment] = []

    # 按空行分割为多个块
    blocks = re.split(r"\n\s*\n", content.strip())

    for block in blocks:
        block = block.strip()
        if not block:
            continue

        lines = block.split("\n")
        # 验证已确保格式正确，直接解析
        index = int(lines[0].strip())
        timestamp_match = TIMESTAMP_PATTERN.match(lines[1].strip())
        start_ms = _parse_timestamp(*timestamp_match.groups()[:4])
        end_ms = _parse_timestamp(*timestamp_match.groups()[4:])
        text = "\n".join(lines[2:]).strip()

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

    logger.info(f"[SRT] 解析完成: {len(segments)} 个片段")
    return segments

"""SRT 字幕生成服务 — 从 Fun-ASR 转写结果生成标准 SRT 格式

支持:
  - Fun-ASR JSON 结果 → SRT
  - 用户文本行字符级匹配分段
  - 按间隔自动分组降级
  - 说话人分离合并 + 名称替换
"""

import logging
import re
from typing import Any

from app.config import SRT_FALLBACK_DURATION_MS, SRT_CHAR_DURATION_ESTIMATE_MS

logger = logging.getLogger(__name__)

# 归一化正则：保留 Unicode 字母数字 + 中文 + 日文假名 + 韩文
_CLEAN_PATTERN = re.compile(
    r"[^\w\u4e00-\u9fff\u3040-\u309f\u30a0-\u30ff\uac00-\ud7af]",
    re.UNICODE,
)


def _safe_float(val: Any, default: float = 0.0) -> float:
    """安全转换为 float，处理 None / 非数字 等情况"""
    try:
        return float(val) if val is not None else default
    except (ValueError, TypeError):
        return default


# ---------------------------------------------------------------------------
# 核心入口
# ---------------------------------------------------------------------------


def generate_srt_from_funasr(
    result: dict,
    text_lines: list[str] | None = None,
    diarization: bool = False,
    speaker_first: str | None = None,
    speaker_second: str | None = None,
) -> tuple[str, list[dict]]:
    """从 Fun-ASR 转写 JSON 结果生成 SRT 字幕。

    Args:
        result: Fun-ASR 转写结果 dict
        text_lines: 用户提供的参考文本行（可选，每行对应一条字幕）
        diarization: 是否启用说话人分离后处理
        speaker_first: 说话人 1 的名称
        speaker_second: 说话人 2 的名称

    Returns:
        (srt_content, segments)
        - srt_content: 标准 SRT 格式字符串
        - segments: 内部片段列表 [{"begin_time": int_ms, "end_time": int_ms, "text": str}]
    """
    # 1. 从 Fun-ASR 结果提取句子列表
    sentences = _extract_sentences(result)
    if not sentences:
        logger.warning("[SRT] Fun-ASR 结果中无有效句子")
        return "", []

    logger.info(f"[SRT] 提取到 {len(sentences)} 个句子")

    # 2. 生成分段
    if text_lines:
        segments = segment_by_lines(text_lines, sentences)
    else:
        segments = _sentences_to_segments(sentences)

    if not segments:
        logger.warning("[SRT] 未生成任何分段")
        return "", []

    # 3. 说话人分离后处理
    if diarization:
        segments = _merge_same_speaker(segments)
        segments = _replace_speaker_names(segments, speaker_first, speaker_second)

    # 4. 后处理：确保时间单调递增
    segments = _postprocess_segments(segments)

    # 5. 生成 SRT
    srt_content = _segments_to_srt(segments)

    logger.info(f"[SRT] 生成完成: segments={len(segments)}, chars={len(srt_content)}")
    return srt_content, segments


# ---------------------------------------------------------------------------
# Fun-ASR JSON → sentence 列表
# ---------------------------------------------------------------------------


def _extract_sentences(result: dict) -> list[dict]:
    """从 Fun-ASR JSON 结果中提取句子列表。

    Fun-ASR 结果结构:
        {"transcripts": [{"sentences": [{begin_time, end_time, text, speaker_id}]}]}

    返回统一格式:
        [{"begin_time": float_s, "end_time": float_s, "text": str, "speaker_id": int|None}]
    """
    sentences: list[dict] = []
    for transcript in result.get("transcripts", []):
        for sentence in transcript.get("sentences", []):
            text = (sentence.get("text") or "").strip()
            if not text:
                continue

            begin = _safe_float(sentence.get("begin_time"), 0.0)
            end = _safe_float(sentence.get("end_time"), begin + 2.0)

            sentences.append({
                "begin_time": begin,
                "end_time": end,
                "text": text,
                "speaker_id": sentence.get("speaker_id"),
            })

    return sentences


# ---------------------------------------------------------------------------
# sentence 列表 → 分段
# ---------------------------------------------------------------------------


def _sentences_to_segments(sentences: list[dict]) -> list[dict]:
    """直接将句子列表转换为分段（毫秒时间戳）。"""
    segments = []
    for s in sentences:
        segments.append({
            "begin_time": int(s["begin_time"] * 1000),
            "end_time": int(s["end_time"] * 1000),
            "text": s["text"],
            "speaker_id": s.get("speaker_id"),
        })
    return segments


# ---------------------------------------------------------------------------
# 用户文本行 → 分段（字符级匹配）
# ---------------------------------------------------------------------------


def segment_by_lines(
    text_lines: list[str],
    sentences: list[dict],
) -> list[dict]:
    """使用用户提供的文本行对 Fun-ASR 句子进行字符级子串匹配分段。

    采用字符级子串匹配而非词级匹配：
    - ASR 常将句末词与下句首词合并，词级匹配会失败
    - 将所有文本归一化后在字符级做子串查找

    Args:
        text_lines: 用户提供的文本行（每行对应一条字幕）
        sentences: Fun-ASR 返回的句子列表 [{begin_time, end_time, text, speaker_id}]

    Returns:
        分段列表: [{"begin_time": int_ms, "end_time": int_ms, "text": str, "speaker_id": int|None}]
    """
    if not sentences:
        return _words_to_segments(sentences)

    # ---- 1. 构建字符→句子索引映射 ----
    # 将所有 ASR 句子文本归一化后拼接，记录每个字符位置对应的句子索引
    char_to_sentence: list[int] = []
    for si, s in enumerate(sentences):
        word_clean = _CLEAN_PATTERN.sub("", s.get("text", "").lower())
        for _ in word_clean:
            char_to_sentence.append(si)

    # 完整的 ASR 归一化文本（用于子串匹配）
    asr_normalized = "".join(
        _CLEAN_PATTERN.sub("", s.get("text", "").lower()) for s in sentences
    )

    if not char_to_sentence or not asr_normalized:
        logger.warning(
            "[SRT] 句子归一化后为空，回退到 _words_to_segments（按间隔分组）"
        )
        return _words_to_segments(sentences)

    # ---- 2. 逐行匹配 ----
    segments: list[dict] = []
    search_start = 0

    for line in text_lines:
        line = line.strip()
        if not line:
            continue

        line_norm = _CLEAN_PATTERN.sub("", line.lower())
        if not line_norm:
            continue

        pos = asr_normalized.find(line_norm, search_start)

        if pos != -1:
            start_si = char_to_sentence[pos]
            end_pos = pos + len(line_norm) - 1
            end_si = (
                char_to_sentence[end_pos]
                if end_pos < len(char_to_sentence)
                else char_to_sentence[-1]
            )

            begin_ms = int(
                _safe_float(sentences[start_si].get("begin_time"), 0.0) * 1000
            )
            end_ms = int(_safe_float(sentences[end_si].get("end_time"), 0.0) * 1000)

            # 取对应句子范围内的 speaker_id（取第一个有值的）
            speaker_id = None
            for si in range(start_si, end_si + 1):
                sid = sentences[si].get("speaker_id")
                if sid is not None:
                    speaker_id = sid
                    break

            segments.append({
                "begin_time": begin_ms,
                "end_time": end_ms,
                "text": line,
                "speaker_id": speaker_id,
            })
            search_start = pos + len(line_norm)
        else:
            logger.warning(f"[SRT] 字符级匹配失败: '{line[:60]}...'，使用估算时间戳")
            last_end = segments[-1]["end_time"] if segments else 0
            estimated_ms = max(len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS, 1000)
            segments.append({
                "begin_time": last_end,
                "end_time": last_end + estimated_ms,
                "text": line,
                "speaker_id": None,
            })

    if not segments:
        logger.warning("[SRT] segment_by_lines 未生成分段，回退到 _words_to_segments")
        return _words_to_segments(sentences)

    logger.info(
        f"[SRT] segment_by_lines: {len(text_lines)} 行 → {len(segments)} 个分段"
    )
    return segments


def _words_to_segments(sentences: list[dict]) -> list[dict]:
    """将句子列表按时间间隔分句（500ms 以上间隔视为新句）。"""
    if not sentences:
        return []

    MAX_GAP_MS = 500
    groups: list[list[dict]] = []
    current_group: list[dict] = []

    for s in sentences:
        begin_ms = int(_safe_float(s.get("begin_time"), 0.0) * 1000)
        end_ms = int(_safe_float(s.get("end_time"), begin_ms + 1000))
        text = s.get("text", "").strip()

        if not text:
            continue

        if current_group:
            last_end = int(_safe_float(current_group[-1].get("end_time"), 0.0) * 1000)
            if begin_ms - last_end > MAX_GAP_MS:
                groups.append(current_group)
                current_group = []

        current_group.append({
            "begin_time": begin_ms,
            "end_time": end_ms,
            "text": text,
            "speaker_id": s.get("speaker_id"),
        })

    if current_group:
        groups.append(current_group)

    segments = []
    for group in groups:
        text = " ".join(g["text"] for g in group)
        begin_ms = group[0]["begin_time"]
        end_ms = group[-1]["end_time"]
        speaker_id = next(
            (g.get("speaker_id") for g in group if g.get("speaker_id") is not None),
            None,
        )
        segments.append({
            "begin_time": begin_ms,
            "end_time": end_ms,
            "text": text,
            "speaker_id": speaker_id,
        })

    return segments


# ---------------------------------------------------------------------------
# 说话人分离后处理
# ---------------------------------------------------------------------------


def _merge_same_speaker(segments: list[dict]) -> list[dict]:
    """将同一说话人的连续分段合并为一条。"""
    if not segments:
        return []

    merged: list[dict] = []
    current: dict | None = None

    for seg in segments:
        sid = seg.get("speaker_id")
        if current is None:
            current = dict(seg)
        elif sid == current.get("speaker_id"):
            current["end_time"] = max(current["end_time"], seg["end_time"])
            current["text"] += " " + seg["text"]
        else:
            merged.append(current)
            current = dict(seg)

    if current is not None:
        merged.append(current)

    logger.info(f"[SRT] 说话人合并: {len(segments)} → {len(merged)}")
    return merged


def _replace_speaker_names(
    segments: list[dict],
    first: str | None,
    second: str | None,
) -> list[dict]:
    """替换分段文本中的说话人编号为自定义名称。

    [说话人1] → [first] 或 [说话人1]
    """
    if not first and not second:
        return segments

    name_map = {"0": first, "1": second}  # speaker_id 0-based
    # 同时支持 1-based
    if first:
        name_map["1"] = first
    if second:
        name_map["2"] = second

    for seg in segments:
        sid = seg.get("speaker_id")
        if sid is not None:
            sid_str = str(sid)
            label = name_map.get(sid_str)
            if label:
                seg["text"] = f"[{label}] {seg['text']}"
            else:
                seg["text"] = f"[说话人{sid + 1}] {seg['text']}"

    return segments


# ---------------------------------------------------------------------------
# SRT 后处理与格式化
# ---------------------------------------------------------------------------


def _postprocess_segments(segments: list[dict]) -> list[dict]:
    """确保分段时间戳单调递增且 end > begin。"""
    segments = [dict(seg) for seg in segments]

    for i, seg in enumerate(segments):
        if seg["end_time"] <= seg["begin_time"]:
            seg["end_time"] = seg["begin_time"] + SRT_FALLBACK_DURATION_MS
        if i > 0 and seg["begin_time"] < segments[i - 1]["end_time"]:
            seg["begin_time"] = segments[i - 1]["end_time"]
            if seg["end_time"] <= seg["begin_time"]:
                seg["end_time"] = seg["begin_time"] + SRT_FALLBACK_DURATION_MS

    return segments


def _format_srt_timestamp(ms: int) -> str:
    """毫秒转 SRT 时间格式 HH:MM:SS,mmm"""
    if ms < 0:
        ms = 0
    hours = ms // 3600000
    minutes = (ms % 3600000) // 60000
    seconds = (ms % 60000) // 1000
    milliseconds = ms % 1000
    return f"{hours:02d}:{minutes:02d}:{seconds:02d},{milliseconds:03d}"


def _segments_to_srt(segments: list[dict]) -> str:
    """将分段列表格式化为 SRT 字符串。"""
    lines = []
    for i, seg in enumerate(segments, start=1):
        start_ts = _format_srt_timestamp(seg["begin_time"])
        end_ts = _format_srt_timestamp(seg["end_time"])
        lines.append(f"{i}")
        lines.append(f"{start_ts} --> {end_ts}")
        lines.append(seg["text"])
        lines.append("")
    return "\n".join(lines)

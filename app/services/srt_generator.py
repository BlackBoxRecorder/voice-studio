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
    merge_speaker: bool = False,
    speaker_first: str | None = None,
    speaker_second: str | None = None,
) -> tuple[str, list[dict], list[int]]:
    """从 Fun-ASR 转写 JSON 结果生成 SRT 字幕。

    Args:
        result: Fun-ASR 转写结果 dict
        text_lines: 用户提供的参考文本行（可选，每行对应一条字幕）
        diarization: 是否启用说话人分离后处理（有参考文本时自动忽略）
        merge_speaker: 是否合并同一说话人连续句子（仅无参考文本 + diarization 时生效）
        speaker_first: 说话人 1 的名称
        speaker_second: 说话人 2 的名称

    Returns:
        (srt_content, segments, warnings)
        - srt_content: 标准 SRT 格式字符串
        - segments: 内部片段列表 [{"begin_time": int_ms, "end_time": int_ms, "text": str}]
        - warnings: 时间戳异常的字幕索引列表（0-based），空列表表示全部正常
    """
    # 1. 从 Fun-ASR 结果提取句子列表
    sentences = _extract_sentences(result)
    if not sentences:
        logger.warning("[SRT] Fun-ASR 结果中无有效句子")
        return "", [], []

    logger.info(f"[SRT] 提取到 {len(sentences)} 个句子")

    # 2. 生成分段 — 两条独立分支
    if text_lines:
        # 分支 A：有参考文本 → 模糊匹配对齐
        try:
            segments = _align_by_reference_text(text_lines, sentences)
        except ValueError as e:
            logger.warning(f"[SRT] 参考文本对齐失败: {e}")
            return "", [], []
    else:
        # 分支 B：无参考文本 → 直接用 sentence 边界
        segments = _sentences_to_segments(sentences)

        # 说话人分离后处理
        if diarization:
            if merge_speaker:
                segments = _merge_same_speaker(segments)
            segments = _replace_speaker_names(segments, speaker_first, speaker_second)

    if not segments:
        logger.warning("[SRT] 未生成任何分段")
        return "", [], []

    # 3. 校验时间戳
    warnings = _validate_segments(segments)

    # 4. 生成 SRT
    srt_content = _segments_to_srt(segments)

    logger.info(f"[SRT] 生成完成: segments={len(segments)}, chars={len(srt_content)}")
    return srt_content, segments, warnings


# ---------------------------------------------------------------------------
# Fun-ASR JSON → sentence 列表
# ---------------------------------------------------------------------------


def _extract_sentences(result: dict) -> list[dict]:
    """从 Fun-ASR JSON 结果中提取句子列表（含 word 级时间戳）。

    Fun-ASR 结果结构:
        {"transcripts": [{"sentences": [{
            begin_time, end_time, text, speaker_id,
            words: [{begin_time, end_time, text, punctuation}]
        }]}]}

    返回统一格式:
        [{"begin_time": float_s, "end_time": float_s, "text": str,
          "speaker_id": int|None, "words": [{begin_time, end_time, text}]}]
    """
    sentences: list[dict] = []
    for transcript in result.get("transcripts", []):
        for sentence in transcript.get("sentences", []):
            text = (sentence.get("text") or "").strip()
            if not text:
                continue

            begin = _safe_float(sentence.get("begin_time"), 0.0)
            end = _safe_float(sentence.get("end_time"), begin + 2.0)

            # 提取 word 级别时间戳（用于更精细的字符对齐）
            words: list[dict] = []
            for w in sentence.get("words", []):
                w_text = (w.get("text") or "").strip()
                if not w_text:
                    continue
                words.append({
                    "begin_time": _safe_float(w.get("begin_time"), begin),
                    "end_time": _safe_float(w.get("end_time"), end),
                    "text": w_text,
                })

            sentences.append({
                "begin_time": begin,
                "end_time": end,
                "text": text,
                "speaker_id": sentence.get("speaker_id"),
                "words": words,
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
# 参考文本 → 分段（字符级模糊匹配）
# ---------------------------------------------------------------------------


def _align_by_reference_text(
    text_lines: list[str],
    sentences: list[dict],
) -> list[dict]:
    """使用参考文本行进行字符级模糊匹配分段。

    基于 Fun-ASR word 级别时间戳构建字符索引，
    用 rapidfuzz 滑动窗口模糊匹配用户文本行。

    Args:
        text_lines: 用户提供的文本行（每行对应一条字幕）
        sentences: Fun-ASR 返回的句子列表，每项可含 words[] 子数组

    Returns:
        分段列表: [{"begin_time": int_ms, "end_time": int_ms, "text": str, "speaker_id": int|None}]
    """
    from rapidfuzz import fuzz

    from app.config import (
        SRT_CHAR_DURATION_ESTIMATE_MS,
        SRT_FUZZY_MATCH_INITIAL_WINDOW,
        SRT_FUZZY_MATCH_MAX_WINDOW,
        SRT_FUZZY_MATCH_THRESHOLD,
    )

    # ---- 1. 展平所有 words ----
    all_words: list[dict] = []
    for s in sentences:
        for w in s.get("words", []):
            all_words.append({
                "begin_time": w["begin_time"],
                "end_time": w["end_time"],
                "text": w["text"],
                "speaker_id": s.get("speaker_id"),
            })

    # ---- 2. 无 word 数据则失败 ----
    if not all_words:
        raise ValueError("Fun-ASR 转写结果缺少 word 级别时间戳，无法进行参考文本对齐")

    # ---- 3. 构建字符→word 索引和归一化字符串 ----
    char_to_word: list[int] = []
    asr_normalized_parts: list[str] = []
    for wi, w in enumerate(all_words):
        word_clean = _CLEAN_PATTERN.sub("", w["text"].lower())
        for _ in word_clean:
            char_to_word.append(wi)
        asr_normalized_parts.append(word_clean)
    asr_normalized = "".join(asr_normalized_parts)

    if not char_to_word or not asr_normalized:
        raise ValueError("Fun-ASR word 归一化后为空，无法进行参考文本对齐")

    # ---- 4. 逐行模糊匹配 ----
    segments: list[dict] = []
    search_start = 0

    for line in text_lines:
        line = line.strip()
        if not line:
            continue

        line_norm = _CLEAN_PATTERN.sub("", line.lower())
        if not line_norm:
            continue

        # 搜索空间已耗尽，剩余行使用估算
        if search_start >= len(asr_normalized):
            last_end = segments[-1]["end_time"] if segments else 0
            estimated_ms = max(len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS, 1000)
            segments.append({
                "begin_time": last_end,
                "end_time": last_end + estimated_ms,
                "text": line,
                "speaker_id": None,
            })
            continue

        # 渐进式窗口搜索：从小窗口开始，逐步扩大，避免重复句子跳远匹配
        window_size = SRT_FUZZY_MATCH_INITIAL_WINDOW
        found_match = False
        while window_size <= SRT_FUZZY_MATCH_MAX_WINDOW:
            search_space = asr_normalized[search_start : search_start + window_size]
            score, _s1_start, _s1_end, dest_start, dest_end = (
                fuzz.partial_ratio_alignment(line_norm, search_space)
            )
            if score >= SRT_FUZZY_MATCH_THRESHOLD:
                found_match = True
                break
            window_size *= 2

        if found_match:
            # 匹配成功 → 映射到 word 时间戳
            abs_start = search_start + dest_start
            abs_end = search_start + dest_end - 1

            start_wi = char_to_word[abs_start]
            end_wi = (
                char_to_word[abs_end]
                if abs_end < len(char_to_word)
                else char_to_word[-1]
            )

            begin_ms = int(all_words[start_wi]["begin_time"] * 1000)
            end_ms = int(all_words[end_wi]["end_time"] * 1000)

            # 取对应 word 范围内的 speaker_id
            speaker_id = None
            for wi in range(start_wi, end_wi + 1):
                sid = all_words[wi].get("speaker_id")
                if sid is not None:
                    speaker_id = sid
                    break

            segments.append({
                "begin_time": begin_ms,
                "end_time": end_ms,
                "text": line,
                "speaker_id": speaker_id,
            })
            search_start = abs_end + 1
        else:
            # 匹配失败 → 估算时间戳
            logger.warning(
                f"[SRT] 模糊匹配失败 (score={score}): '{line[:60]}...'，使用估算时间戳"
            )
            last_end = segments[-1]["end_time"] if segments else 0
            estimated_ms = max(len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS, 1000)
            segments.append({
                "begin_time": last_end,
                "end_time": last_end + estimated_ms,
                "text": line,
                "speaker_id": None,
            })

    if not segments:
        logger.warning("[SRT] _align_by_reference_text 未生成分段")

    logger.info(f"[SRT] 模糊匹配: {len(text_lines)} 行 → {len(segments)} 个分段")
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

    # Fun-ASR speaker_id 从 0 开始: 0 → first, 1 → second
    name_map = {}
    if first:
        name_map[0] = first
    if second:
        name_map[1] = second

    for seg in segments:
        sid = seg.get("speaker_id")
        if sid is not None:
            label = name_map.get(sid)
            if label:
                seg["text"] = f"[{label}] {seg['text']}"
            else:
                seg["text"] = f"[说话人{sid + 1}] {seg['text']}"

    return segments


# ---------------------------------------------------------------------------
# SRT 后处理与格式化
# ---------------------------------------------------------------------------


def _validate_segments(segments: list[dict]) -> list[int]:
    """校验分段时间戳，返回有问题的字幕索引列表（0-based）。

    校验规则：
    1. end_time <= begin_time（零时长或负时长）
    2. begin_time < 前一段 end_time（时间重叠）
    """
    bad_indices: list[int] = []
    for i, seg in enumerate(segments):
        if seg["end_time"] <= seg["begin_time"]:
            bad_indices.append(i)
        elif i > 0 and seg["begin_time"] < segments[i - 1]["end_time"]:
            bad_indices.append(i)
    if bad_indices:
        logger.warning(f"[SRT] 时间戳校验发现 {len(bad_indices)} 条异常: {bad_indices}")
    return bad_indices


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

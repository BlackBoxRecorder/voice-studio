"""SRT 字幕生成服务 - 将 DashScope 转写结果转为标准 SRT 格式"""

import logging
from typing import Any

logger = logging.getLogger(__name__)


def generate_srt(transcription: Any, text_lines: list[str] | None = None) -> str:
    """将转写结果生成 SRT 格式字符串。

    当提供 text_lines 时，利用 ASR 词级时间戳将每行文案对齐到准确时间范围。
    否则直接使用 ASR 句级时间戳生成字幕。
    """
    if text_lines:
        # 过滤空行
        lines = [line.strip() for line in text_lines if line.strip()]
        if lines:
            segments = _generate_aligned_segments(transcription, lines)
            if segments:
                return _segments_to_srt(segments)
            logger.warning("[SRT] 文本对齐失败，回退到句级生成")

    # 原有逻辑：直接从转写结果提取
    segments = _extract_segments(transcription)
    if not segments:
        raise ValueError("无法从转写结果中提取有效片段")

    segments = _infer_end_times(segments)
    return _segments_to_srt(segments)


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


# ============================================================
# 文本对齐生成路径
# ============================================================


def _generate_aligned_segments(
    transcription: Any, text_lines: list[str]
) -> list[dict] | None:
    """利用 ASR 时间戳将用户文本行对齐到准确的时间范围。"""
    char_timeline = _build_char_timeline(transcription)
    if not char_timeline:
        return None

    segments = _align_lines_to_timeline(char_timeline, text_lines)
    if not segments:
        return None

    return segments


def _build_char_timeline(transcription: Any) -> list[dict]:
    """从转写结果构建字符级时间线。

    返回 [{"char": "最", "time": 320}, {"char": "近", "time": 440}, ...]
    优先使用 words 数组（词级时间戳），降级使用 sentence 级插值。
    """
    sentences = _extract_sentences_raw(transcription)
    if not sentences:
        return []

    timeline = []
    for sentence in sentences:
        words = sentence.get("words")
        if words and isinstance(words, list) and len(words) > 0:
            # 使用词级时间戳
            for word in words:
                word_text = word.get("text") or ""
                word_begin = int(word.get("begin_time") or 0)
                word_end = int(word.get("end_time") or word_begin)
                _interpolate_chars(timeline, word_text, word_begin, word_end)
        else:
            # 降级：用句级时间戳插值
            text = sentence.get("text") or ""
            begin = int(sentence.get("begin_time") or sentence.get("start_time") or 0)
            end = int(sentence.get("end_time") or begin)
            _interpolate_chars(timeline, text, begin, end)

    return timeline


def _interpolate_chars(
    timeline: list[dict], text: str, begin_time: int, end_time: int
) -> None:
    """将文本的每个字符按时间均匀分配到时间线中。"""
    if not text:
        return
    duration = end_time - begin_time
    for i, char in enumerate(text):
        if len(text) > 1:
            t = begin_time + int(duration * i / (len(text) - 1))
        else:
            t = begin_time
        timeline.append({"char": char, "time": t})


def _extract_sentences_raw(transcription: Any) -> list[dict]:
    """从转写结果中提取原始 sentence 对象（保留 words 数组）。

    按格式优先级提取，返回 sentence dict 列表。
    """
    if not transcription or not isinstance(transcription, dict):
        return []

    # 格式 1: transcripts[].sentences[]
    if isinstance(transcription.get("transcripts"), list):
        sentences = []
        for transcript in transcription["transcripts"]:
            if isinstance(transcript.get("sentences"), list):
                sentences.extend(transcript["sentences"])
        if sentences:
            return sentences

    # 格式 2: sentences[]
    if isinstance(transcription.get("sentences"), list):
        return transcription["sentences"]

    # 格式 3: results[]
    if isinstance(transcription.get("results"), list):
        return transcription["results"]

    # 格式 4: output.sentences[]
    if isinstance(transcription.get("output"), dict):
        output = transcription["output"]
        if isinstance(output.get("sentences"), list):
            return output["sentences"]

    return []


def _align_lines_to_timeline(
    char_timeline: list[dict], text_lines: list[str]
) -> list[dict]:
    """将用户文本行顺序对齐到字符时间线。

    使用顺序贪心匹配：维护 cursor 指向时间线位置，
    对每行文本从 cursor 开始逐字符匹配。
    """
    # 构建归一化时间线
    norm_entries = []  # [{"idx": int, "char": str}]
    for i, entry in enumerate(char_timeline):
        c = entry["char"]
        if c.isalnum():
            norm_entries.append({"idx": i, "char": c.lower()})

    if not norm_entries:
        return []

    cursor = 0  # 在 norm_entries 中的位置
    segments = []
    total_audio_begin = char_timeline[0]["time"]
    total_audio_end = char_timeline[-1]["time"]

    for line in text_lines:
        # 归一化用户文本行
        norm_line = [c.lower() for c in line if c.isalnum()]
        if not norm_line:
            continue

        # 从 cursor 开始顺序匹配
        match_start_idx = None  # 原始 char_timeline 中的 index
        match_end_idx = None
        line_pos = 0
        scan = cursor

        while scan < len(norm_entries) and line_pos < len(norm_line):
            if norm_entries[scan]["char"] == norm_line[line_pos]:
                if match_start_idx is None:
                    match_start_idx = norm_entries[scan]["idx"]
                match_end_idx = norm_entries[scan]["idx"]
                line_pos += 1
            scan += 1

        # 计算匹配率
        match_ratio = line_pos / len(norm_line) if norm_line else 0

        if match_start_idx is not None and match_ratio >= 0.4:
            begin_time = char_timeline[match_start_idx]["time"]
            # end_time 使用匹配到的最后一个字符的下一个字符时间，或最后字符时间 + 缓冲
            if match_end_idx + 1 < len(char_timeline):
                end_time = char_timeline[match_end_idx + 1]["time"]
            else:
                end_time = char_timeline[match_end_idx]["time"] + 500

            segments.append({
                "begin_time": begin_time,
                "end_time": end_time,
                "text": line.strip(),
            })
            cursor = scan  # 推进 cursor
        else:
            # 匹配失败：使用前一段 end_time 作为起点
            prev_end = segments[-1]["end_time"] if segments else total_audio_begin
            duration = max(2000, len(line) * 150)
            segments.append({
                "begin_time": prev_end,
                "end_time": prev_end + duration,
                "text": line.strip(),
            })
            # 不推进 cursor，让后续行继续尝试匹配

    # 后处理：确保时间单调递增且 end > begin
    for i, seg in enumerate(segments):
        if seg["end_time"] <= seg["begin_time"]:
            seg["end_time"] = seg["begin_time"] + 2000
        if i > 0 and seg["begin_time"] < segments[i - 1]["end_time"]:
            seg["begin_time"] = segments[i - 1]["end_time"]
            if seg["end_time"] <= seg["begin_time"]:
                seg["end_time"] = seg["begin_time"] + 2000

    # 最后一段的 end_time 不超过音频总时长（加缓冲）
    if segments and segments[-1]["end_time"] > total_audio_end + 2000:
        segments[-1]["end_time"] = total_audio_end + 1000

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


# ============================================================
# 原有句级提取逻辑（无 text_lines 时使用）
# ============================================================


def _extract_segments(transcription: Any) -> list[dict]:
    """按优先级从转写结果中提取片段列表。

    与前端 file-transcription.js 的 handleTranscriptionResult 保持一致。
    """
    if not transcription:
        return []

    # 格式 1: transcripts 数组
    if isinstance(transcription, dict) and isinstance(
        transcription.get("transcripts"), list
    ):
        segments = []
        for transcript in transcription["transcripts"]:
            if isinstance(transcript.get("sentences"), list):
                for s in transcript["sentences"]:
                    text = (s.get("text") or "").strip()
                    if text:
                        segments.append(
                            {
                                "begin_time": int(s.get("begin_time") or 0),
                                "end_time": _get_end_time(s),
                                "text": text,
                            }
                        )
            elif transcript.get("text"):
                text = transcript["text"].strip()
                if text:
                    segments.append(
                        {
                            "begin_time": int(transcript.get("begin_time") or 0),
                            "end_time": _get_end_time(transcript),
                            "text": text,
                        }
                    )
        if segments:
            return segments

    # 格式 2: sentences 数组
    if isinstance(transcription, dict) and isinstance(
        transcription.get("sentences"), list
    ):
        segments = []
        for s in transcription["sentences"]:
            text = (s.get("text") or s.get("content") or "").strip()
            if text:
                segments.append(
                    {
                        "begin_time": int(
                            s.get("begin_time") or s.get("start_time") or 0
                        ),
                        "end_time": _get_end_time(s),
                        "text": text,
                    }
                )
        if segments:
            return segments

    # 格式 3: results 数组
    if isinstance(transcription, dict) and isinstance(
        transcription.get("results"), list
    ):
        segments = []
        for r in transcription["results"]:
            text = (
                r.get("text") or r.get("transcript") or r.get("content") or ""
            ).strip()
            if text:
                segments.append(
                    {
                        "begin_time": int(
                            r.get("begin_time") or r.get("start_time") or 0
                        ),
                        "end_time": _get_end_time(r),
                        "text": text,
                    }
                )
        if segments:
            return segments

    # 格式 4: output 嵌套
    if isinstance(transcription, dict) and isinstance(transcription.get("output"), dict):
        output = transcription["output"]
        if isinstance(output.get("sentences"), list):
            segments = []
            for s in output["sentences"]:
                text = (s.get("text") or s.get("content") or "").strip()
                if text:
                    segments.append(
                        {
                            "begin_time": int(
                                s.get("begin_time") or s.get("start_time") or 0
                            ),
                            "end_time": _get_end_time(s),
                            "text": text,
                        }
                    )
            if segments:
                return segments
        if output.get("text"):
            text = str(output["text"]).strip()
            if text:
                return [{"begin_time": 0, "end_time": None, "text": text}]

    # 格式 5: 简单文本
    if isinstance(transcription, dict) and isinstance(transcription.get("text"), str):
        text = transcription["text"].strip()
        if text:
            return [{"begin_time": 0, "end_time": None, "text": text}]

    # 格式 6: 纯字符串
    if isinstance(transcription, str):
        text = transcription.strip()
        if text:
            return [{"begin_time": 0, "end_time": None, "text": text}]

    return []


def _get_end_time(item: dict) -> int | None:
    """从片段中提取 end_time，缺失则返回 None。"""
    val = item.get("end_time")
    if val is not None:
        return int(val)
    return None


def _infer_end_times(segments: list[dict]) -> list[dict]:
    """推断缺失的 end_time。

    策略：
    - 无 end_time 时用下一句 begin_time
    - 最后一句用 begin_time + max(3000, len(text) * 200)
    - 纯文本无时间戳时生成 10 秒时长
    """
    for i, seg in enumerate(segments):
        if seg["end_time"] is not None:
            continue
        if i + 1 < len(segments):
            seg["end_time"] = segments[i + 1]["begin_time"]
        else:
            duration = max(3000, len(seg["text"]) * 200)
            seg["end_time"] = seg["begin_time"] + duration

        # 确保 end_time > begin_time
        if seg["end_time"] <= seg["begin_time"]:
            seg["end_time"] = seg["begin_time"] + 3000

    return segments

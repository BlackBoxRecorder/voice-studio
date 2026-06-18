"""302.AI 字幕强制对齐服务 - 音频 + 文本 → 精确时间戳字幕

将音频文件和正确的参考文本发送到 302.AI 的强制对齐 API，
利用 Whisper + Silero VAD + TDNN 对齐模型获取词级/句级精确时间戳。
相比纯 ASR + 文本匹配方式，对齐精度显著更高。
"""

import logging
import re
from typing import Any

import httpx

from app.config import (
    ALIGNMENT_API_KEY,
    ALIGNMENT_API_BASE,
    ALIGNMENT_MODEL,
    ALIGNMENT_VAD_MODEL,
    ALIGNMENT_ALIGN_MODEL,
    SRT_CHAR_DURATION_ESTIMATE_MS,
)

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


async def align_audio_with_text(
    audio_data: bytes,
    filename: str,
    reference_text: str,
    mime_type: str = "audio/wav",
) -> dict[str, Any] | None:
    """调用 302.AI 强制对齐 API，将音频与参考文本对齐。

    Args:
        audio_data: 音频文件二进制数据
        filename: 音频文件名
        reference_text: 参考文本（正确文案）
        mime_type: 音频 MIME 类型

    Returns:
        对齐结果 dict，含 segments（句级时间戳）和 words（词级时间戳），失败返回 None
    """
    if not ALIGNMENT_API_KEY:
        logger.error("[Alignment] 未配置 API_KEY_302AI 环境变量")
        return None

    # DEBUG: 打印使用的密钥（前8位+后4位）
    masked_key = (
        ALIGNMENT_API_KEY[:8] + "****" + ALIGNMENT_API_KEY[-4:]
        if len(ALIGNMENT_API_KEY) > 12
        else "***"
    )
    logger.info(
        f"[Alignment] 使用 API Key: {masked_key}, 完整密钥: {ALIGNMENT_API_KEY}"
    )

    url = f"{ALIGNMENT_API_BASE}/v1/audio/alignments"

    # 构建 multipart form
    files = {"file": (filename, audio_data, mime_type)}
    data = {
        "text": reference_text,
        "model": ALIGNMENT_MODEL,
        "vad_model": ALIGNMENT_VAD_MODEL,
        "preprocessing": "none",
        "response_format": "verbose_json",
        "alignment_model": ALIGNMENT_ALIGN_MODEL,
    }

    try:
        async with httpx.AsyncClient(timeout=300.0) as client:
            response = await client.post(
                url,
                files=files,
                data=data,
                headers={
                    "Authorization": f"Bearer {ALIGNMENT_API_KEY}",
                    "Accept": "application/json",
                },
            )
            response.raise_for_status()
            result = response.json()
    except httpx.HTTPStatusError as e:
        logger.error(
            f"[Alignment] API 请求失败: status={e.response.status_code}, body={e.response.text[:500]}"
        )
        return None
    except httpx.RequestError as e:
        logger.error(f"[Alignment] 网络请求异常: {e}")
        return None

    logger.info(
        f"[Alignment] 对齐完成, segments={len(result.get('segments', []))}, "
        f"words={len(result.get('words', []))}"
    )
    return result


def extract_segments(
    alignment_result: dict[str, Any],
) -> list[dict[str, Any]]:
    """从对齐结果中提取标准化片段列表。

    支持多种响应格式：
    - verbose_json: segments[] 含 start/end/text
    - 直接返回 segments 或 words

    Args:
        alignment_result: align_audio_with_text 的返回值

    Returns:
        标准化片段列表: [{"begin_time": int_ms, "end_time": int_ms, "text": str}]
    """
    segments_raw = alignment_result.get("segments", [])
    if not segments_raw:
        # 降级：尝试从 words 构造
        words = alignment_result.get("words", [])
        if words:
            return _words_to_segments(words)
        logger.warning("[Alignment] 对齐结果中无 segments 和 words")
        return []

    segments = []
    for seg in segments_raw:
        text = seg.get("text", "").strip()
        if not text:
            continue

        start = _safe_float(seg.get("start"), 0.0)
        end = _safe_float(seg.get("end") or seg.get("end_time"), start + 2.0)

        # 转换为毫秒整数
        begin_ms = int(start * 1000)
        end_ms = int(end * 1000)

        segments.append({
            "begin_time": begin_ms,
            "end_time": end_ms,
            "text": text,
            # 保留原始词级信息（如有）
            "words": seg.get("words", []),
        })

    # 当 segments 存在但所有 segment 文本均为空时，回退到词级数据
    if not segments:
        words = alignment_result.get("words", [])
        if words:
            logger.info("[Alignment] segments 无有效文本，回退到词级时间戳")
            return _words_to_segments(words)
        logger.warning("[Alignment] 对齐结果中无有效文本")

    return segments


def segment_by_lines(
    text_lines: list[str],
    words: list[dict],
) -> list[dict[str, Any]]:
    """使用用户提供的文本行对词级时间戳进行分段（字符级子串匹配）。

    当 API 返回的 segments 数过少（如只有 1 段覆盖整个音频），
    利用 API 的词级时间戳 + 用户按行提交的文案进行精确分段。

    采用字符级子串匹配而非词级匹配：
    - Whisper 常将句末词与下句首词合并为一个 token（如 "garden?Garden"），
      词级匹配会失败
    - 将所有文本归一化（去非字母数字、小写）后在字符级做子串查找，
      通过字符位置反查词索引获取时间戳

    Args:
        text_lines: 用户提供的文本行（每行对应一条字幕）
        words: API 返回的词级时间戳，[{word, start, end}]

    Returns:
        分段列表: [{"begin_time": int_ms, "end_time": int_ms, "text": str}]
    """
    if not words:
        return _words_to_segments(words)

    # ---- 1. 构建字符→词索引映射 ----
    # 将每个 API 词去除非字母数字/标点后小写，记录每个字符位置对应的词索引
    char_to_word: list[int] = []  # char_pos → word_idx
    for wi, w in enumerate(words):
        word_text = w.get("word", "").strip().lower()
        word_clean = _CLEAN_PATTERN.sub("", word_text)
        for _ in word_clean:
            char_to_word.append(wi)

    # 完整的 API 归一化文本（用于子串匹配）
    api_normalized = "".join(
        _CLEAN_PATTERN.sub("", w.get("word", "").strip().lower()) for w in words
    )

    if not char_to_word or not api_normalized:
        logger.warning(
            "[Alignment] 词级时间戳归一化后为空，"
            "回退到 _words_to_segments（按间隔分组）"
        )
        return _words_to_segments(words)

    # ---- 2. 逐行匹配 ----
    segments: list[dict[str, Any]] = []
    search_start = 0  # 在 api_normalized 中的搜索起始字符位置

    for line in text_lines:
        line = line.strip()
        if not line:
            continue

        # 归一化用户文本行
        line_norm = _CLEAN_PATTERN.sub("", line.lower())
        if not line_norm:
            continue

        # 在 API 文本中查找当前行
        pos = api_normalized.find(line_norm, search_start)

        if pos != -1:
            # 通过字符位置反查对应的词索引
            start_wi = char_to_word[pos]
            end_pos = pos + len(line_norm) - 1
            if end_pos < len(char_to_word):
                end_wi = char_to_word[end_pos]
            else:
                end_wi = char_to_word[-1]

            begin_ms = int(_safe_float(words[start_wi].get("start"), 0.0) * 1000)
            end_ms = int(_safe_float(words[end_wi].get("end"), 0.0) * 1000)
            segments.append({
                "begin_time": begin_ms,
                "end_time": end_ms,
                "text": line,
            })
            search_start = pos + len(line_norm)
        else:
            # 匹配失败时使用估算值
            logger.warning(
                f"[Alignment] 字符级匹配失败，行: '{line[:60]}...'，"
                f"将在归一化文本中继续搜索"
            )
            last_end = segments[-1]["end_time"] if segments else 0
            estimated_ms = max(len(line_norm) * SRT_CHAR_DURATION_ESTIMATE_MS, 1000)
            segments.append({
                "begin_time": last_end,
                "end_time": last_end + estimated_ms,
                "text": line,
            })

    if not segments:
        logger.warning(
            "[Alignment] segment_by_lines 未生成任何分段，回退到 _words_to_segments"
        )
        return _words_to_segments(words)

    logger.info(
        f"[Alignment] segment_by_lines(字符级): "
        f"{len(text_lines)} 行 → {len(segments)} 个分段"
    )
    return segments


def _words_to_segments(words: list[dict]) -> list[dict[str, Any]]:
    """将词级时间戳转为句级片段（简单按时间间隔分句）"""
    if not words:
        return []

    # 按最大间隔 500ms 分组，就是，如果两个 word之间的时间间隔大于此值，就认为是新的一句
    MAX_GAP_S = 0.5
    groups: list[list[dict]] = []
    current_group: list[dict] = []

    for word in words:
        word_start = _safe_float(word.get("start"), 0.0)
        word_end = _safe_float(word.get("end"), word_start)
        word_text = word.get("word", "")

        if not word_text:
            continue

        if current_group:
            last_end = _safe_float(current_group[-1].get("end"), 0.0)
            if word_start - last_end > MAX_GAP_S:
                groups.append(current_group)
                current_group = []

        current_group.append({
            "start": word_start,
            "end": word_end,
            "word": word_text,
        })

    if current_group:
        groups.append(current_group)

    segments = []
    for group in groups:
        text = " ".join(w["word"] for w in group)
        begin_ms = int(group[0]["start"] * 1000)
        end_ms = int(group[-1]["end"] * 1000)
        segments.append({
            "begin_time": begin_ms,
            "end_time": end_ms,
            "text": text,
        })

    return segments

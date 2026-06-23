"""SRT 字幕语音合成服务

根据 SRT 字幕文件的时间戳合成语音，确保合成的音频时间轴与 SRT 精确匹配。
使用 pydub 进行音频拼接和静音填充。
"""

import uuid
import asyncio
import logging
from collections.abc import Callable
from io import BytesIO

from pydub import AudioSegment

from app.config import FILES_DIR
from app.services.dashscope import cosyvoice_tts_realtime as tts_realtime
from app.services.srt_parser import SrtSegment

logger = logging.getLogger(__name__)


class SrtTtsService:
    """SRT 字幕语音合成服务"""

    def __init__(self):
        """初始化服务"""
        pass

    async def synthesize(
        self,
        srt_segments: list[SrtSegment],
        voice_id: str,
        voice_type: str = "basic",
        rate: float = 1.0,
    ) -> tuple[bytes, int, int]:
        """合成 SRT 字幕为语音

        Args:
            srt_segments: SRT 片段列表
            voice_id: 音色 ID
            voice_type: 音色类型 (basic/custom)
            rate: 语速 [0.5, 2.0]，默认 1.0

        Returns:
            tuple: (MP3 音频数据, 总时长ms, 片段数量)

        Raises:
            ValueError: 当合成失败时
        """
        if not srt_segments:
            raise ValueError("SRT 片段列表为空")

        audio_segments: list[AudioSegment] = []
        total_segments = len(srt_segments)

        for i, segment in enumerate(srt_segments):
            logger.info(
                f"[SRT TTS] 合成片段 {i + 1}/{total_segments}: {segment.text[:30]}..."
            )

            # 1. 合成单个片段
            segment_audio = self._synthesize_segment(
                segment.text, voice_id, voice_type, rate
            )

            # 2. 填充静音到目标时长
            target_duration = segment.end_ms - segment.start_ms
            segment_audio = self._pad_to_duration(segment_audio, target_duration)

            # 3. 添加片段间间隔
            if i < total_segments - 1:
                gap_ms = srt_segments[i + 1].start_ms - segment.end_ms
                if gap_ms > 0:
                    segment_audio += self._create_silence(gap_ms)

            audio_segments.append(segment_audio)

        # 4. 拼接所有片段
        final_audio = self._concatenate_segments(audio_segments)

        # 5. 导出为 MP3
        mp3_data = self._export_mp3(final_audio)

        logger.info(
            f"[SRT TTS] 合成完成: {total_segments} 个片段, 总时长 {len(final_audio)}ms"
        )

        return mp3_data, len(final_audio), total_segments

    async def synthesize_with_progress(
        self,
        srt_segments: list[SrtSegment],
        voice_id: str,
        voice_type: str = "basic",
        rate: float = 1.0,
        on_progress: Callable[[int, int], None] | None = None,
        max_concurrency: int = 5,
    ) -> tuple[bytes, int, int]:
        """合成 SRT 字幕为语音（带进度回调 + 并发优化）

        相比 synthesize 方法，增加了：
        - 进度回调：每完成一个片段调用 on_progress(done, total)
        - 并发合成：使用 Semaphore 控制并发数，大幅缩短总耗时

        Args:
            srt_segments: SRT 片段列表
            voice_id: 音色 ID
            voice_type: 音色类型 (basic/custom)
            rate: 语速 [0.5, 2.0]
            on_progress: 进度回调 (completed, total)，在 event loop 中安全调用
            max_concurrency: 最大并发合成数（默认 5）

        Returns:
            tuple: (MP3 音频数据, 总时长ms, 片段数量)
        """
        if not srt_segments:
            raise ValueError("SRT 片段列表为空")

        total_segments = len(srt_segments)
        sem = asyncio.Semaphore(max_concurrency)
        done_count = 0
        lock = asyncio.Lock()

        async def process_one(
            index: int, segment: SrtSegment
        ) -> tuple[int, AudioSegment]:
            """合成单个片段并填充静音，返回 (原始序号, 音频片段)"""
            nonlocal done_count

            async with sem:
                # 将同步阻塞的 TTS 调用放入线程池
                segment_audio = await asyncio.to_thread(
                    self._synthesize_segment,
                    segment.text,
                    voice_id,
                    voice_type,
                    rate,
                )

                # 填充静音到目标时长
                target_duration = segment.end_ms - segment.start_ms
                segment_audio = self._pad_to_duration(segment_audio, target_duration)

                # 添加片段间间隔
                if index < total_segments - 1:
                    gap_ms = srt_segments[index + 1].start_ms - segment.end_ms
                    if gap_ms > 0:
                        segment_audio += self._create_silence(gap_ms)

                # 更新进度（线程安全）
                async with lock:
                    done_count += 1
                    if on_progress:
                        on_progress(done_count, total_segments)

                return index, segment_audio

        # 并发执行所有片段
        tasks = [process_one(i, seg) for i, seg in enumerate(srt_segments)]
        results = await asyncio.gather(*tasks, return_exceptions=True)

        # 检查失败的片段
        errors = [r for r in results if isinstance(r, Exception)]
        if errors:
            raise ValueError(
                f"{len(errors)}/{total_segments} 个片段合成失败: {errors[0]}"
            )

        # 按原始序号排序后拼接（异常项已在上面过滤）
        results.sort(key=lambda x: x[0])
        audio_segments = [seg for _, seg in results]

        # 拼接所有片段
        final_audio = self._concatenate_segments(audio_segments)

        # 导出为 MP3
        mp3_data = self._export_mp3(final_audio)

        logger.info(
            f"[SRT TTS] 合成完成: {total_segments} 个片段, "
            f"总时长 {len(final_audio)}ms, 并发数={max_concurrency}"
        )

        return mp3_data, len(final_audio), total_segments

    def _synthesize_segment(
        self,
        text: str,
        voice_id: str,
        voice_type: str,
        rate: float = 1.0,
    ) -> AudioSegment:
        """合成单个文本片段

        Args:
            text: 要合成的文本
            voice_id: 音色 ID
            voice_type: 音色类型 (basic/custom)
            rate: 语速 [0.5, 2.0]

        Returns:
            pydub AudioSegment 对象

        Raises:
            ValueError: 当合成失败时
        """
        try:
            # 根据音色类型选择模型
            if voice_type == "custom":
                model = "cosyvoice-v3.5-plus"
            else:
                model = "cosyvoice-v3-flash"

            audio_data, _, _ = tts_realtime.synthesize(
                text=text,
                voice=voice_id,
                model=model,
                speech_rate=rate,
            )

            if not audio_data:
                raise ValueError("TTS 合成失败: 未返回音频数据")

            # 将 MP3 数据转换为 pydub AudioSegment
            with BytesIO(audio_data) as buf:
                audio_segment = AudioSegment.from_mp3(buf)
            return audio_segment

        except Exception as e:
            logger.error(f"[SRT TTS] 片段合成失败: {e}")
            raise ValueError(f"片段合成失败: {e}")

    def _pad_to_duration(
        self,
        audio: AudioSegment,
        target_duration_ms: int,
    ) -> AudioSegment:
        """填充静音到目标时长

        Args:
            audio: 原始音频
            target_duration_ms: 目标时长（毫秒）

        Returns:
            填充后的音频
        """
        current_duration = len(audio)
        if current_duration < target_duration_ms:
            silence_duration = target_duration_ms - current_duration
            silence = self._create_silence(silence_duration)
            return audio + silence
        elif current_duration > target_duration_ms:
            logger.warning(
                f"[SRT TTS] 音频时长 ({current_duration}ms) 超过目标时长 "
                f"({target_duration_ms}ms)，不进行截断"
            )
        return audio

    def _create_silence(self, duration_ms: int) -> AudioSegment:
        """创建静音音频

        Args:
            duration_ms: 静音时长（毫秒）

        Returns:
            静音音频片段
        """
        return AudioSegment.silent(duration=duration_ms)

    def _concatenate_segments(
        self,
        segments: list[AudioSegment],
    ) -> AudioSegment:
        """拼接多个音频片段

        Args:
            segments: 音频片段列表

        Returns:
            拼接后的音频
        """
        if not segments:
            return AudioSegment.empty()

        result = segments[0]
        for segment in segments[1:]:
            result += segment
        return result

    def _export_mp3(self, audio: AudioSegment) -> bytes:
        """导出为 MP3 格式

        Args:
            audio: pydub AudioSegment 对象

        Returns:
            MP3 格式的音频数据
        """
        buffer = BytesIO()
        audio.export(buffer, format="mp3")
        return buffer.getvalue()


def save_audio_file(audio_data: bytes, prefix: str = "tts_srt") -> tuple[str, str]:
    """保存音频文件到磁盘

    Args:
        audio_data: MP3 音频数据
        prefix: 文件名前缀

    Returns:
        tuple: (文件名, 访问路径)
    """
    filename = f"{prefix}_{uuid.uuid4().hex[:8]}.mp3"
    output_path = FILES_DIR / filename
    output_path.parent.mkdir(exist_ok=True)

    with open(output_path, "wb") as f:
        f.write(audio_data)

    return filename, f"/files/{filename}"

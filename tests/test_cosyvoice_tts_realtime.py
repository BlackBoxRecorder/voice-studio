"""CosyVoice WebSocket TTS 集成测试

用法: 从项目根目录运行
    python tests/test_cosyvoice_tts_realtime.py

前置条件:
    - .env 中已配置 DASHSCOPE_API_KEY

说明:
    非流式合成会将音频保存到 tests/output_ws_tts.mp3。
"""

import sys
from pathlib import Path

# 将项目根目录加入 sys.path，确保能导入 app 包
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_PROJECT_ROOT))

from dotenv import load_dotenv  # noqa: E402
from dashscope.audio.tts_v2 import AudioFormat, ResultCallback  # noqa: E402
from app.services.dashscope import (  # noqa: E402
    tts_synthesize as ws_synthesize,
    StreamingSynthesizer,
)

# ============================================================
# 可编辑测试参数 — 请在此处填写你的测试数据
# ============================================================
TEST_TEXT: str = "你好，这是一段 WebSocket 语音合成测试。"
TEST_VOICE: str = "longanyang"
TEST_MODEL: str = "cosyvoice-v3-flash"


# ============================================================
# 环境初始化
# ============================================================
load_dotenv(_PROJECT_ROOT / ".env")


def _header(title: str) -> None:
    print(f"\n{'=' * 60}")
    print(f"  {title}")
    print(f"{'=' * 60}")


# ---- 自定义回调 ----


class TestCallback(ResultCallback):
    """收集流式合成数据的回调"""

    def __init__(self) -> None:
        super().__init__()
        self.received_bytes: int = 0
        self.chunks: list[bytes] = []

    def on_data(self, data: bytes) -> None:
        self.received_bytes += len(data)
        self.chunks.append(data)

    def on_complete(self) -> None:
        print(f"  [回调] 合成完成，共收到 {len(self.chunks)} 个分片")


# ---- 主测试 ----


def main() -> None:
    print("CosyVoice WebSocket TTS 测试")
    print(f"文本: {TEST_TEXT}")
    print(f"音色: {TEST_VOICE}")
    print(f"模型: {TEST_MODEL}")

    # ---- 1. synthesize — 非流式合成 ----
    _header("1. synthesize() — 非流式合成")
    try:
        audio_data, request_id, first_delay = ws_synthesize(
            text=TEST_TEXT,
            voice=TEST_VOICE,
            model=TEST_MODEL,
            format=AudioFormat.MP3_48000HZ_MONO_256KBPS,
        )
        print(f">>> request_id: {request_id}")
        print(f">>> 首包延迟: {first_delay}ms")
        print(f">>> 音频大小: {len(audio_data)} 字节 ({len(audio_data) / 1024:.1f} KB)")

        # 保存音频文件
        output_dir = _PROJECT_ROOT / "tests"
        output_path = output_dir / "output_ws_tts.mp3"
        output_path.write_bytes(audio_data)
        print(f">>> 音频已保存至: {output_path}")
    except Exception as e:
        print(f"[ERROR] synthesize 失败: {e}")

    # ---- 2. StreamingSynthesizer — 单向流式合成 ----
    _header("2. StreamingSynthesizer — 单向流式合成")
    try:
        callback = TestCallback()
        synth = StreamingSynthesizer(
            model=TEST_MODEL,
            voice=TEST_VOICE,
            callback=callback,
        )
        synth.call(TEST_TEXT)

        print(
            f">>> 收到音频字节数: {callback.received_bytes} "
            f"({callback.received_bytes / 1024:.1f} KB)"
        )
        print(f">>> 分片数: {len(callback.chunks)}")
    except Exception as e:
        print(f"[ERROR] StreamingSynthesizer 失败: {e}")

    _header("测试完成")
    print("所有测试项已执行完毕。")


if __name__ == "__main__":
    main()

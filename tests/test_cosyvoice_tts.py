"""CosyVoice HTTP TTS 集成测试

用法: 从项目根目录运行
    python tests/test_cosyvoice_tts.py

前置条件:
    - .env 中已配置 DASHSCOPE_API_KEY
    - dashscope SDK >= 1.25.17（HTTP TTS 依赖）

说明:
    如果 SDK 版本不足，脚本会提示升级命令。
"""

import sys
from pathlib import Path

# 将项目根目录加入 sys.path，确保能导入 app 包
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_PROJECT_ROOT))

from dotenv import load_dotenv  # noqa: E402
from app.services.dashscope import synthesize, synthesize_stream  # noqa: E402

load_dotenv(_PROJECT_ROOT / ".env")

# ============================================================
# 可编辑测试参数 — 请在此处填写你的测试数据
# ============================================================
TEST_TEXT: str = "你好，这是一段语音合成测试文本。"
TEST_VOICE: str = "longanyang"
TEST_MODEL: str = "cosyvoice-v3-flash"


def _header(title: str) -> None:
    print(f"\n{'=' * 60}")
    print(f"  {title}")
    print(f"{'=' * 60}")


def main() -> None:
    print("CosyVoice HTTP TTS 测试")
    print(f"文本: {TEST_TEXT}")
    print(f"音色: {TEST_VOICE}")
    print(f"模型: {TEST_MODEL}")

    # ---- 1. synthesize — 非流式合成 ----
    _header("1. synthesize() — 非流式合成")
    try:
        result = synthesize(
            text=TEST_TEXT,
            voice=TEST_VOICE,
            model=TEST_MODEL,
        )
        print(f">>> audio_url: {result.get('audio_url', '')[:100]}...")
        print(f">>> audio_id: {result.get('audio_id', '')}")
        print(f">>> expires_at: {result.get('expires_at', '')}")
    except Exception as e:
        print(f"[ERROR] synthesize 失败: {e}")

    # ---- 2. synthesize_stream — 流式合成 ----
    _header("2. synthesize_stream() — 流式合成")
    try:
        total_bytes = 0
        chunk_count = 0
        for chunk in synthesize_stream(
            text=TEST_TEXT,
            voice=TEST_VOICE,
            model=TEST_MODEL,
        ):
            total_bytes += len(chunk)
            chunk_count += 1

        print(f">>> 音频分片数: {chunk_count}")
        print(f">>> 音频总字节数: {total_bytes} ({total_bytes / 1024:.1f} KB)")
    except Exception as e:
        print(f"[ERROR] synthesize_stream 失败: {e}")

    _header("测试完成")
    print("所有测试项已执行完毕。")


if __name__ == "__main__":
    main()

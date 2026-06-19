"""Fun-ASR 实时语音识别集成测试

用法: 从项目根目录运行
    python tests/test_fun_asr_realtime.py

前置条件:
    - .env 中已配置 DASHSCOPE_API_KEY
    - 下方 TEST_AUDIO_FILE_PATH 需替换为有效的本地音频文件路径
      （推荐 WAV 格式, 16kHz 单声道）
"""

import sys
from pathlib import Path

# 将项目根目录加入 sys.path，确保能导入 app 包
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_PROJECT_ROOT))

from dotenv import load_dotenv  # noqa: E402
from dashscope.audio.asr import RecognitionCallback, RecognitionResult  # noqa: E402
from app.services.dashscope import StreamingRecognizer, transcribe_file  # noqa: E402

load_dotenv(_PROJECT_ROOT / ".env")


# ============================================================
# 可编辑测试参数 — 请在此处填写你的测试数据
# ============================================================
TEST_AUDIO_FILE_PATH: str = "/path/to/your/audio.wav"


def _header(title: str) -> None:
    print(f"\n{'=' * 60}")
    print(f"  {title}")
    print(f"{'=' * 60}")


# ---- 自定义回调 ----


class TestCallback(RecognitionCallback):
    """收集识别结果的回调"""

    def __init__(self) -> None:
        super().__init__()
        self.sentences: list[str] = []

    def on_event(self, result: RecognitionResult) -> None:
        sentence = result.get_sentence()
        if sentence and sentence.get("text"):
            text = sentence["text"]
            self.sentences.append(text)
            print(f"  [实时] {text}")


# ---- 主测试 ----


def main() -> None:
    print("Fun-ASR 实时语音识别测试")
    print(f"音频文件: {TEST_AUDIO_FILE_PATH}")

    if not Path(TEST_AUDIO_FILE_PATH).exists():
        print(f"[ERROR] 音频文件不存在: {TEST_AUDIO_FILE_PATH}")
        return

    # ---- 1. transcribe_file — 非流式识别 ----
    _header("1. transcribe_file() — 非流式识别")
    try:
        result = transcribe_file(file_path=TEST_AUDIO_FILE_PATH)
        sentence = result.get_sentence()
        if sentence:
            print(f">>> 识别文本: {sentence.get('text', '')}")
            print(f">>> 句子详情: {sentence}")
        else:
            print(">>> 未识别到文本")
    except Exception as e:
        print(f"[ERROR] transcribe_file 失败: {e}")

    # ---- 2. StreamingRecognizer — 流式识别 ----
    _header("2. StreamingRecognizer — 流式识别")
    try:
        callback = TestCallback()
        recognizer = StreamingRecognizer(
            model="fun-asr-realtime",
            format="wav",
            sample_rate=16000,
            callback=callback,
        )

        recognizer.start()

        # 分块读取音频文件发送
        chunk_size = 3200  # 100ms @ 16kHz 16bit mono
        with open(TEST_AUDIO_FILE_PATH, "rb") as f:
            # 跳过 WAV 头 (44 bytes)
            f.seek(44)
            total_bytes = 0
            while True:
                chunk = f.read(chunk_size)
                if not chunk:
                    break
                recognizer.send_audio_frame(chunk)
                total_bytes += len(chunk)

        recognizer.stop()

        print(f">>> 发送音频字节数: {total_bytes}")
        print(f">>> 识别句子数: {len(callback.sentences)}")
        print(f">>> 完整文本: {' '.join(callback.sentences)}")
    except Exception as e:
        print(f"[ERROR] StreamingRecognizer 失败: {e}")

    _header("测试完成")
    print("所有测试项已执行完毕。")


if __name__ == "__main__":
    main()

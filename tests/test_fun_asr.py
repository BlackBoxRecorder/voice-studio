"""Fun-ASR 录音文件转写集成测试

用法: 从项目根目录运行
    python tests/test_fun_asr.py

前置条件:
    - .env 中已配置 DASHSCOPE_API_KEY
    - 下方 TEST_AUDIO_URL 需替换为有效的公网音频 URL

说明:
    本脚本会提交真实的 Fun-ASR 转写任务并阻塞等待完成，
    单个音频文件转写耗时通常为音频时长的 1/5 ~ 1/3。
"""

import sys
from pathlib import Path

# 将项目根目录加入 sys.path，确保能导入 app 包
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_PROJECT_ROOT))

from dotenv import load_dotenv  # noqa: E402
from app.services.dashscope import (  # noqa: E402
    submit_task,
    fetch_task,
    wait_task,
    download_result,
    transcribe,
)

load_dotenv(_PROJECT_ROOT / ".env")


# ============================================================
# 可编辑测试参数 — 请在此处填写你的测试数据
# ============================================================
TEST_AUDIO_URL: str = "PASTE_YOUR_AUDIO_URL_HERE"


def _header(title: str) -> None:
    print(f"\n{'=' * 60}")
    print(f"  {title}")
    print(f"{'=' * 60}")


def main() -> None:
    print("Fun-ASR 录音文件转写测试")
    print(f"音频 URL: {TEST_AUDIO_URL}")

    # ---- 1. submit_task ----
    _header("1. submit_task() — 提交转写任务")
    task_id = None
    try:
        task_id = submit_task(audio_url=TEST_AUDIO_URL)
        print(f">>> task_id: {task_id}")
    except Exception as e:
        print(f"[ERROR] submit_task 失败: {e}")

    # ---- 2. fetch_task ----
    _header("2. fetch_task() — 查询任务状态（非阻塞）")
    if task_id:
        try:
            response = fetch_task(task_id)
            print(f">>> status_code: {response.status_code}")
            print(f">>> output: {response.output}")
        except Exception as e:
            print(f"[ERROR] fetch_task 失败: {e}")
    else:
        print("[SKIP] 无有效 task_id，跳过")

    # ---- 3. wait_task ----
    _header("3. wait_task() — 阻塞等待转写完成")
    transcription_url = None
    if task_id:
        try:
            transcription_url = wait_task(task_id)
            print(f">>> transcription_url: {transcription_url}")
        except Exception as e:
            print(f"[ERROR] wait_task 失败: {e}")
    else:
        print("[SKIP] 无有效 task_id，跳过")

    # ---- 4. download_result ----
    _header("4. download_result() — 下载转写结果")
    if transcription_url:
        try:
            result = download_result(transcription_url)
            # 打印关键信息
            transcripts = result.get("transcripts", [])
            print(f">>> 转写段落数: {len(transcripts)}")
            for i, t in enumerate(transcripts[:3]):
                print(
                    f"    [{i}] channel={t.get('channel_id')}, "
                    f"sentences={len(t.get('sentences', []))}"
                )
            if len(transcripts) > 3:
                print(f"    ... (共 {len(transcripts)} 段)")
        except Exception as e:
            print(f"[ERROR] download_result 失败: {e}")
    else:
        print("[SKIP] 无有效 transcription_url，跳过")

    # ---- 5. transcribe (一键转写) ----
    _header("5. transcribe() — 一键转写")
    try:
        result = transcribe(audio_url=TEST_AUDIO_URL)
        transcripts = result.get("transcripts", [])
        print(f">>> 转写段落数: {len(transcripts)}")
        for i, t in enumerate(transcripts[:3]):
            sentences = t.get("sentences", [])
            if sentences:
                first = sentences[0].get("text", "")[:60]
                print(f"    [{i}] {first}...")
    except Exception as e:
        print(f"[ERROR] transcribe 失败: {e}")

    _header("测试完成")
    print("所有测试项已执行完毕。")


if __name__ == "__main__":
    main()

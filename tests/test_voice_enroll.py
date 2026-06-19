"""声音复刻集成测试

用法: 从项目根目录运行
    python tests/test_voice_enroll.py

前置条件:
    - .env 中已配置 DASHSCOPE_API_KEY
    - 下方 TEST_AUDIO_URL 需替换为有效的公网音频 URL

说明:
    本脚本会创建音色 → 查询音色 → 删除音色，完整验证 CRUD 流程。
    注意：create_voice 是异步任务，返回 voice_id 后音色可能处于训练中。
"""

import sys
from pathlib import Path

# 将项目根目录加入 sys.path，确保能导入 app 包
_PROJECT_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(_PROJECT_ROOT))

from app.services.dashscope import (  # noqa: E402
    create_voice,
    list_voices,
    query_voice,
    delete_voice,
)
from dotenv import load_dotenv  # noqa: E402

load_dotenv(_PROJECT_ROOT / ".env")


# ============================================================
# 可编辑测试参数 — 请在此处填写你的测试数据
# ============================================================
TEST_AUDIO_URL: str = "PASTE_YOUR_AUDIO_URL_HERE"
TEST_VOICE_PREFIX: str = "test_voice"
TEST_TARGET_MODEL: str = "cosyvoice-v3-plus"


def _header(title: str) -> None:
    print(f"\n{'=' * 60}")
    print(f"  {title}")
    print(f"{'=' * 60}")


def main() -> None:
    print("声音复刻测试")
    print(f"参考音频 URL: {TEST_AUDIO_URL}")
    print(f"音色前缀: {TEST_VOICE_PREFIX}")
    print(f"目标模型: {TEST_TARGET_MODEL}")

    # ---- 1. list_voices — 列出已有音色 ----
    _header("1. list_voices() — 列出已有音色")
    try:
        req_id, voices = list_voices(prefix=TEST_VOICE_PREFIX, page_size=5)
        print(f">>> request_id: {req_id}")
        print(f">>> 音色数量: {len(voices)}")
        for v in voices[:5]:
            print(
                f"    - {v.get('voice_id', '?')}: {v.get('voice_name', '?')} "
                f"[status={v.get('status', '?')}]"
            )
    except Exception as e:
        print(f"[ERROR] list_voices 失败: {e}")

    # ---- 2. create_voice — 创建音色 ----
    _header("2. create_voice() — 创建新音色")
    voice_id = None
    try:
        req_id, voice_id = create_voice(
            target_model=TEST_TARGET_MODEL,
            prefix=TEST_VOICE_PREFIX,
            url=TEST_AUDIO_URL,
        )
        print(f">>> request_id: {req_id}")
        print(f">>> voice_id: {voice_id}")
    except Exception as e:
        print(f"[ERROR] create_voice 失败: {e}")

    # ---- 3. query_voice — 查询音色详情 ----
    _header("3. query_voice() — 查询音色详情")
    if voice_id:
        try:
            req_id, details = query_voice(voice_id)
            print(f">>> request_id: {req_id}")
            print(f">>> voice_id: {details.get('voice_id', '')}")
            print(f">>> voice_name: {details.get('voice_name', '')}")
            print(f">>> status: {details.get('status', '')}")
            print(f">>> target_model: {details.get('target_model', '')}")
        except Exception as e:
            print(f"[ERROR] query_voice 失败: {e}")
    else:
        print("[SKIP] 无有效 voice_id，跳过")

    # ---- 4. delete_voice — 删除测试音色 ----
    _header("4. delete_voice() — 删除测试音色")
    if voice_id:
        try:
            req_id = delete_voice(voice_id)
            print(f">>> request_id: {req_id}")
            print(f">>> 已删除 voice_id: {voice_id}")
        except Exception as e:
            print(f"[ERROR] delete_voice 失败: {e}")
    else:
        print("[SKIP] 无有效 voice_id，跳过")

    _header("测试完成")
    print("所有测试项已执行完毕。")


if __name__ == "__main__":
    main()

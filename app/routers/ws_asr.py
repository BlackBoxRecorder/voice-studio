"""WebSocket 实时 ASR 路由 — 基于 DashScope SDK Recognition"""

import json
import base64
import asyncio
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect
from dashscope.audio.asr import RecognitionCallback, RecognitionResult

from app.services.dashscope.fun_asr_realtime import StreamingRecognizer
from app.config import WS_AUDIO_CHUNK_SIZE_LIMIT

logger = logging.getLogger(__name__)
router = APIRouter()

# 支持的实时模型映射
REALTIME_MODELS = {
    "fun-asr-realtime": {
        "sample_rate": 16000,
        "format": "pcm",
    },
}


class _WSCallback(RecognitionCallback):
    """WebSocket 识别回调 — 将 SDK 结果转发给前端

    SDK 的 Recognition 类在独立线程中回调本类方法，因此不能直接使用
    asyncio.create_task()，必须通过 run_coroutine_threadsafe() 将协程
    调度到主事件循环中执行。
    """

    def __init__(self, websocket: WebSocket):
        self._ws = websocket
        self._loop = asyncio.get_running_loop()

    def _schedule(self, coro):
        """将协程安全调度到主事件循环（兼容跨线程回调）"""
        return asyncio.run_coroutine_threadsafe(coro, self._loop)

    def on_open(self) -> None:
        logger.info("[WS ASR] 识别连接已建立")
        self._schedule(
            self._safe_send({"type": "connected", "message": "已连接到语音识别服务"})
        )

    def on_close(self) -> None:
        logger.info("[WS ASR] 识别连接已关闭")

    def on_complete(self) -> None:
        logger.info("[WS ASR] 识别完成")
        self._schedule(
            self._safe_send({"type": "finished", "message": "识别任务已完成"})
        )

    def on_error(self, result: RecognitionResult) -> None:
        error_msg = result.message if hasattr(result, "message") else str(result)
        logger.error(f"[WS ASR] 识别错误: {error_msg}")
        self._schedule(
            self._safe_send({"type": "error", "message": f"语音识别错误: {error_msg}"})
        )

    def on_event(self, result: RecognitionResult) -> None:
        sentence = result.get_sentence()
        text = sentence.get("text", "")
        if not text:
            return

        if RecognitionResult.is_sentence_end(sentence):
            # 最终结果
            self._schedule(
                self._safe_send({
                    "type": "transcription_final",
                    "text": text,
                    "beginTime": sentence.get("begin_time"),
                    "endTime": sentence.get("end_time"),
                })
            )
        else:
            # 中间结果
            self._schedule(
                self._safe_send({"type": "transcription_interim", "text": text})
            )

    async def _safe_send(self, msg: dict) -> None:
        """安全发送消息到前端（捕获 WebSocket 断开异常）"""
        try:
            await self._ws.send_json(msg)
        except Exception:
            pass


@router.websocket("/ws/asr")
async def websocket_asr_endpoint(websocket: WebSocket):
    """WebSocket 实时 ASR 端点 — 基于 DashScope SDK Recognition

    客户端协议：
    - {"type": "start", "model": "fun-asr-realtime"} → 开始识别
    - {"type": "audio", "audio": "<base64>"} → 发送音频帧
    - {"type": "stop"} → 结束识别
    """
    await websocket.accept()
    await websocket.send_json({"type": "ready", "message": "WebSocket 连接已建立"})

    recognizer: StreamingRecognizer | None = None

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                continue

            msg_type = message.get("type", "")

            if msg_type == "start":
                model = "fun-asr-realtime"
                model_cfg = REALTIME_MODELS[model]

                # 如果已有识别器，先停止
                if recognizer:
                    try:
                        recognizer.stop()
                    except Exception:
                        pass
                    recognizer = None

                # 创建回调并初始化识别器
                callback = _WSCallback(websocket)
                recognizer = StreamingRecognizer(
                    model=model,
                    format=model_cfg["format"],
                    sample_rate=model_cfg["sample_rate"],
                    callback=callback,
                )
                recognizer.start()
                logger.info(f"[WS ASR] 开始识别, 模型: {model}")

            elif msg_type == "audio":
                if recognizer:
                    audio_data = message.get("audio")
                    if not audio_data or not isinstance(audio_data, str):
                        await websocket.send_json({
                            "type": "error",
                            "message": "音频数据格式错误，应为 base64 字符串",
                        })
                        continue
                    if len(audio_data) > WS_AUDIO_CHUNK_SIZE_LIMIT:
                        await websocket.send_json({
                            "type": "error",
                            "message": "音频数据包过大，最大支持 1MB",
                        })
                        continue
                    # base64 → bytes
                    try:
                        audio_bytes = base64.b64decode(audio_data)
                    except Exception:
                        await websocket.send_json({
                            "type": "error",
                            "message": "音频 base64 解码失败",
                        })
                        continue
                    try:
                        recognizer.send_audio_frame(audio_bytes)
                    except Exception as e:
                        logger.warning(f"[WS ASR] 发送音频帧失败，识别器已断开: {e}")
                        recognizer = None
                        await websocket.send_json({
                            "type": "error",
                            "message": "语音识别会话已断开，请重新开始录音",
                        })

            elif msg_type in ("stop", "finish"):
                logger.info("[WS ASR] 客户端请求结束识别")
                if recognizer:
                    try:
                        recognizer.stop()
                    except Exception as e:
                        logger.warning(f"[WS ASR] 停止识别异常: {e}")
                    recognizer = None

    except WebSocketDisconnect:
        logger.info("[WS ASR] 客户端断开连接")
    except Exception as e:
        logger.error(f"[WS ASR] WebSocket 异常: {e}", exc_info=True)
    finally:
        if recognizer:
            try:
                recognizer.stop()
            except Exception:
                pass
            recognizer = None

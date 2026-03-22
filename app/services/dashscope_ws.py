"""DashScope WebSocket 代理 - 封装 Qwen ASR 和 DashScope/Fun-ASR 两种协议"""

import json
import base64
import time
import random
import string
import logging
from typing import AsyncGenerator

import websockets

from app.config import (
    DASHSCOPE_API_KEY,
    DASHSCOPE_REALTIME_URL,
    DASHSCOPE_INFERENCE_URL,
    MODEL_CONFIG,
)

logger = logging.getLogger(__name__)


def _generate_id(prefix: str = "event") -> str:
    return f"{prefix}_{int(time.time() * 1000)}_{''.join(random.choices(string.ascii_lowercase + string.digits, k=9))}"


class DashScopeWSProxy:
    """DashScope WebSocket 代理，统一处理两种 ASR 协议"""

    def __init__(self):
        self.ws = None
        self.protocol = None  # "qwen" or "dashscope"
        self.model = None
        self.task_id = None
        self._connected = False

    @property
    def is_connected(self) -> bool:
        return self._connected and self.ws is not None

    async def connect(self, model: str) -> bool:
        """连接到 DashScope WebSocket 服务"""
        if not DASHSCOPE_API_KEY:
            raise RuntimeError("未配置 DASHSCOPE_API_KEY")

        config = MODEL_CONFIG.get(model)
        if not config:
            raise ValueError(f"不支持的模型: {model}")

        self.model = model
        self.protocol = config["protocol"]

        if self.protocol == "qwen":
            return await self._connect_qwen(model, config)
        else:
            return await self._connect_dashscope(model, config)

    async def _connect_qwen(self, model: str, config: dict) -> bool:
        """连接 Qwen ASR (OpenAI realtime 风格协议)"""
        from urllib.parse import quote

        ws_url = f"{DASHSCOPE_REALTIME_URL}?model={quote(model)}"
        headers = {
            "Authorization": f"Bearer {DASHSCOPE_API_KEY}",
            "OpenAI-Beta": "realtime=v1",
        }

        self.ws = await websockets.connect(ws_url, additional_headers=headers)
        self._connected = True
        logger.info(f"[Qwen ASR] 连接成功, 模型: {model}")

        # 发送会话配置
        session_update = {
            "event_id": _generate_id("event"),
            "type": "session.update",
            "session": {
                "modalities": ["text"],
                "input_audio_format": "pcm",
                "sample_rate": config["sampleRate"],
                "input_audio_transcription": {"language": "zh"},
                "turn_detection": {
                    "type": "server_vad",
                    "threshold": 0.0,
                    "silence_duration_ms": 400,
                },
            },
        }
        await self.ws.send(json.dumps(session_update))
        logger.info("[Qwen ASR] 会话配置已发送")
        return True

    async def _connect_dashscope(self, model: str, config: dict) -> bool:
        """连接 DashScope ASR (Fun-ASR/Paraformer 协议)"""
        ws_url = f"{DASHSCOPE_INFERENCE_URL}?api_key={DASHSCOPE_API_KEY}"
        headers = {
            "Authorization": f"Bearer {DASHSCOPE_API_KEY}",
        }

        self.ws = await websockets.connect(ws_url, additional_headers=headers)
        self._connected = True
        logger.info(f"[DashScope ASR] 连接成功, 模型: {model}")

        # 发送启动识别消息
        self.task_id = _generate_id("task")
        start_message = {
            "header": {
                "action": "run-task",
                "task_id": self.task_id,
                "streaming": "duplex",
            },
            "payload": {
                "task_group": "audio",
                "task": "asr",
                "function": "recognition",
                "model": model,
                "parameters": {
                    "format": config["format"],
                    "sample_rate": config["sampleRate"],
                    "enable_vad": True,
                    "enable_timestamp": True,
                },
                "input": {},
            },
        }
        await self.ws.send(json.dumps(start_message))
        logger.info("[DashScope ASR] 启动识别消息已发送")
        return True

    async def send_audio(self, base64_data: str):
        """发送音频数据"""
        if not self.is_connected:
            return

        if self.protocol == "qwen":
            # Qwen: JSON 格式包含 base64 音频
            audio_event = {
                "event_id": _generate_id("event"),
                "type": "input_audio_buffer.append",
                "audio": base64_data,
            }
            await self.ws.send(json.dumps(audio_event))
        else:
            # DashScope: 直接发送二进制数据
            binary_data = base64.b64decode(base64_data)
            await self.ws.send(binary_data)

    async def commit(self):
        """提交音频 (Qwen ASR 非 VAD 模式)"""
        if not self.is_connected or self.protocol != "qwen":
            return

        commit_event = {
            "event_id": _generate_id("event"),
            "type": "input_audio_buffer.commit",
        }
        await self.ws.send(json.dumps(commit_event))

    async def finish(self):
        """发送结束消息"""
        if not self.is_connected:
            return

        try:
            if self.protocol == "qwen":
                finish_event = {
                    "event_id": _generate_id("event"),
                    "type": "session.finish",
                }
                await self.ws.send(json.dumps(finish_event))
            else:
                finish_message = {
                    "header": {
                        "action": "finish-task",
                        "task_id": self.task_id,
                    },
                    "payload": {"input": {}},
                }
                await self.ws.send(json.dumps(finish_message))
        except Exception as e:
            logger.warning(f"发送结束消息失败: {e}")

    async def receive(self) -> AsyncGenerator[list[dict], None]:
        """接收上游消息并归一化，以列表形式 yield 多条消息"""
        if not self.ws:
            return

        try:
            async for raw_message in self.ws:
                if isinstance(raw_message, bytes):
                    raw_message = raw_message.decode("utf-8")

                try:
                    parsed = json.loads(raw_message)
                except json.JSONDecodeError:
                    logger.warning(f"无法解析消息: {raw_message[:200]}")
                    continue

                normalized = self._normalize_message(parsed)
                if normalized:
                    yield normalized
        except websockets.exceptions.ConnectionClosed:
            logger.info("DashScope WebSocket 连接已关闭")
        except Exception as e:
            logger.error(f"接收消息异常: {e}")

    def _normalize_message(self, parsed: dict) -> list[dict]:
        """将上游消息归一化为前端期望格式，返回消息列表"""
        messages = []

        # 始终转发原始消息
        messages.append({"type": "asr_message", "data": parsed})

        if self.protocol == "qwen":
            messages.extend(self._normalize_qwen(parsed))
        else:
            messages.extend(self._normalize_dashscope(parsed))

        return messages

    def _normalize_qwen(self, message: dict) -> list[dict]:
        """归一化 Qwen ASR 消息"""
        msg_type = message.get("type", "")
        results = []

        if msg_type == "session.created":
            results.append({
                "type": "connected",
                "message": "已连接到语音识别服务",
                "model": self.model,
                "sessionId": message.get("session", {}).get("id"),
            })
        elif msg_type == "conversation.item.input_audio_transcription.text":
            if message.get("text"):
                results.append({"type": "transcription_interim", "text": message["text"]})
        elif msg_type == "conversation.item.input_audio_transcription.completed":
            if message.get("transcript"):
                results.append({"type": "transcription_final", "text": message["transcript"]})
        elif msg_type == "input_audio_buffer.speech_started":
            results.append({"type": "speech_started"})
        elif msg_type == "input_audio_buffer.speech_stopped":
            results.append({"type": "speech_stopped"})
        elif msg_type == "session.finished":
            result = {"type": "finished"}
            if message.get("transcript"):
                result["transcript"] = message["transcript"]
            results.append(result)
        elif msg_type == "error":
            results.append({
                "type": "error",
                "message": message.get("error", {}).get("message", "识别服务错误"),
            })

        return results

    def _normalize_dashscope(self, message: dict) -> list[dict]:
        """归一化 DashScope/Fun-ASR 消息"""
        event = message.get("header", {}).get("event", "")
        result = (
            message.get("payload", {}).get("output", {}).get("sentence")
            or message.get("payload", {}).get("output", {}).get("result")
        )
        results = []

        if event == "task-started":
            self.task_id = message.get("header", {}).get("task_id", self.task_id)
            results.append({
                "type": "connected",
                "message": "已连接到语音识别服务",
                "model": self.model,
                "taskId": self.task_id,
            })
        elif event == "result-generated":
            if result:
                text = result.get("text") or result.get("transcription", "")

                # 判断是否为最终结果
                is_fun_asr_realtime = self.model and self.model.startswith("fun-asr-realtime")
                if is_fun_asr_realtime:
                    import re
                    ends_with_punct = bool(re.search(r"[。！？.!?]$", text))
                    is_final = result.get("is_final") is True or (ends_with_punct and len(text) > 1)
                else:
                    is_final = result.get("is_final") or result.get("end_time") is not None

                if text:
                    if is_final:
                        results.append({
                            "type": "transcription_final",
                            "text": text,
                            "beginTime": result.get("begin_time"),
                            "endTime": result.get("end_time"),
                        })
                    else:
                        results.append({"type": "transcription_interim", "text": text})
        elif event == "task-finished":
            results.append({"type": "finished", "message": "识别任务已完成"})
        elif event == "task-failed":
            error_msg = message.get("payload", {}).get("message", "识别任务失败")
            results.append({"type": "error", "message": error_msg})
        elif event == "error":
            error_msg = message.get("payload", {}).get("message", "服务错误")
            results.append({"type": "error", "message": error_msg})

        return results

    async def close(self):
        """关闭连接"""
        self._connected = False
        if self.ws:
            try:
                await self.ws.close()
            except Exception:
                pass
            self.ws = None

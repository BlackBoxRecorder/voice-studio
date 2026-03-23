"""WebSocket 实时 ASR 代理路由"""

import json
import asyncio
import logging

from fastapi import APIRouter, WebSocket, WebSocketDisconnect

from app.services.dashscope_ws import DashScopeWSProxy
from app.config import MODEL_CONFIG, WS_AUDIO_CHUNK_SIZE_LIMIT

logger = logging.getLogger(__name__)
router = APIRouter()


@router.websocket("/ws/asr")
async def websocket_asr_endpoint(websocket: WebSocket):
    """WebSocket 实时 ASR 端点 - 代理浏览器与 DashScope 之间的双向通信"""
    await websocket.accept()

    # 发送欢迎消息
    await websocket.send_json({"type": "ready", "message": "WebSocket 连接已建立"})

    proxy = DashScopeWSProxy()
    upstream_task = None

    async def upstream_listener():
        """监听 DashScope 上游消息，转发给浏览器"""
        try:
            async for messages in proxy.receive():
                for msg in messages:
                    try:
                        await websocket.send_json(msg)
                    except Exception:
                        return
        except Exception as e:
            logger.warning(f"上游监听异常: {e}")
            try:
                await websocket.send_json(
                    {"type": "error", "message": f"语音识别服务连接异常: {str(e)}"}
                )
            except Exception:
                pass

    try:
        while True:
            raw = await websocket.receive_text()
            try:
                message = json.loads(raw)
            except json.JSONDecodeError:
                continue

            msg_type = message.get("type", "")

            if msg_type == "start":
                model = message.get("model", "qwen3-asr-flash-realtime")
                config = MODEL_CONFIG.get(model)

                if not config:
                    await websocket.send_json(
                        {"type": "error", "message": f"不支持的模型: {model}"}
                    )
                    continue

                # 如果已有连接，先关闭
                if proxy.is_connected:
                    if upstream_task:
                        upstream_task.cancel()
                        try:
                            await upstream_task
                        except (asyncio.CancelledError, Exception):
                            pass

                try:
                    # 安全模式：先创建新连接，成功后才关闭旧连接
                    new_proxy = DashScopeWSProxy()
                    try:
                        await new_proxy.connect(model)
                        await proxy.close()  # 新连接成功后才关闭旧的
                        proxy = new_proxy
                    except Exception as e:
                        logger.warning(f"连接语音识别服务失败: {e}")
                        await new_proxy.close()  # 失败时清理新 proxy
                        raise
                    # 启动上游消息监听
                    upstream_task = asyncio.create_task(upstream_listener())
                except Exception as e:
                    await websocket.send_json(
                        {"type": "error", "message": f"连接语音识别服务失败: {str(e)}"}
                    )

            elif msg_type == "audio":
                if proxy.is_connected and message.get("audio"):
                    audio_data = message["audio"]
                    if not isinstance(audio_data, str):
                        await websocket.send_json(
                            {"type": "error", "message": "音频数据格式错误，应为 base64 字符串"}
                        )
                        continue
                    if len(audio_data) > WS_AUDIO_CHUNK_SIZE_LIMIT:
                        await websocket.send_json(
                            {"type": "error", "message": "音频数据包过大，最大支持 1MB"}
                        )
                        continue
                    await proxy.send_audio(audio_data)

            elif msg_type == "commit":
                if proxy.is_connected:
                    await proxy.commit()

            elif msg_type in ("stop", "finish"):
                logger.debug("[Client] 结束识别")
                if proxy.is_connected:
                    await proxy.finish()
                # 等待上游任务处理剩余消息
                if upstream_task:
                    try:
                        await asyncio.wait_for(upstream_task, timeout=5.0)
                    except (asyncio.TimeoutError, asyncio.CancelledError, Exception):
                        pass
                    upstream_task = None
                await proxy.close()
                proxy = DashScopeWSProxy()

    except WebSocketDisconnect:
        logger.debug("[Client] 断开连接")
    except Exception as e:
        logger.error(f"[Client] WebSocket 异常: {e}", exc_info=True)
    finally:
        if upstream_task:
            upstream_task.cancel()
            try:
                await upstream_task
            except (asyncio.CancelledError, Exception):
                pass
        await proxy.close()

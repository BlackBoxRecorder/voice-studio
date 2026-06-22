import { createContext } from "preact";
import { useContext } from "preact/hooks";
import { useCallback, useMemo, useRef } from "preact/hooks";
import { useWebSocket } from "../hooks/useWebSocket";
import type { WsMessage } from "../types";

export interface WebSocketContextValue {
  /** 当前是否已连接 */
  isConnected: boolean;
  /** WebSocket readyState */
  readyState: number;
  /** 重连次数已耗尽，需用户手动重连 */
  reconnectExhausted: boolean;
  /** 手动建立连接 */
  connect: () => void;
  /** 主动断开连接 */
  close: () => void;
  /** 发送消息（仅在已连接时有效） */
  send: (data: unknown) => void;
  /** 注册消息回调（每次渲染时更新，保证拿到最新回调） */
  setOnMessage: (cb: (msg: WsMessage) => void) => void;
}

export const WebSocketContext = createContext<WebSocketContextValue | null>(
  null,
);

export function useWebSocketContext(): WebSocketContextValue {
  const ctx = useContext(WebSocketContext);
  if (!ctx) {
    throw new Error(
      "useWebSocketContext must be used within WebSocketProvider",
    );
  }
  return ctx;
}

/**
 * WebSocket Provider 内部实现
 *
 * 将 useWebSocket 包装为全局单例，供任意页面访问连接状态。
 * 连接不会在挂载时自动建立，需由业务代码显式调用 connect()。
 */
export function WebSocketProvider({
  children,
}: {
  children: preact.ComponentChildren;
}) {
  const onMessageCbRef = useRef<(msg: WsMessage) => void>(() => {});

  const handleMessage = useCallback((msg: WsMessage) => {
    onMessageCbRef.current(msg);
  }, []);

  const ws = useWebSocket(null, {
    onMessage: handleMessage,
    autoReconnect: true,
  });

  const setOnMessage = useCallback((cb: (msg: WsMessage) => void) => {
    onMessageCbRef.current = cb;
  }, []);

  const value = useMemo<WebSocketContextValue>(
    () => ({
      isConnected: ws.isConnected,
      readyState: ws.readyState,
      reconnectExhausted: ws.reconnectExhausted,
      connect: ws.connect,
      close: ws.close,
      send: ws.send,
      setOnMessage,
    }),
    [
      ws.isConnected,
      ws.readyState,
      ws.reconnectExhausted,
      ws.connect,
      ws.close,
      ws.send,
      setOnMessage,
    ],
  );

  return (
    <WebSocketContext.Provider value={value}>
      {children}
    </WebSocketContext.Provider>
  );
}

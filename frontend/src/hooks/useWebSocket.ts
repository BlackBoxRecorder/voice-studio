import { useRef, useState, useCallback, useEffect } from "preact/hooks";
import type { WsMessage } from "../types";
import { WS_RECONNECT_DELAY } from "../config";

const MAX_RECONNECT_ATTEMPTS = 5;

interface UseWebSocketOptions {
  onMessage: (msg: WsMessage) => void;
  autoReconnect?: boolean;
  reconnectDelay?: number;
}

interface UseWebSocketReturn {
  send: (data: unknown) => void;
  readyState: number;
  isConnected: boolean;
  reconnectExhausted: boolean;
  lastError: Event | null;
  connect: () => void;
  close: () => void;
}

function getWsUrl(): string {
  const protocol = window.location.protocol === "https:" ? "wss:" : "ws:";
  return `${protocol}//${window.location.host}/ws/asr`;
}

export function useWebSocket(
  url: string | null,
  options: UseWebSocketOptions,
): UseWebSocketReturn {
  const {
    onMessage,
    autoReconnect = true,
    reconnectDelay = WS_RECONNECT_DELAY,
  } = options;

  const wsRef = useRef<WebSocket | null>(null);
  const [readyState, setReadyState] = useState<number>(WebSocket.CLOSED);
  const [lastError, setLastError] = useState<Event | null>(null);
  const [reconnectExhausted, setReconnectExhausted] = useState(false);
  const manualCloseRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const reconnectAttemptRef = useRef(0);
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  // Ref to break circular dependency between scheduleReconnect and doConnect
  const doConnectRef = useRef<() => void>(() => {});

  const scheduleReconnect = useCallback(() => {
    if (manualCloseRef.current || !autoReconnect) return;
    if (reconnectAttemptRef.current >= MAX_RECONNECT_ATTEMPTS) {
      console.warn(
        `[WebSocket] 已达最大重连次数 (${MAX_RECONNECT_ATTEMPTS})，停止重连`,
      );
      setReconnectExhausted(true);
      return;
    }
    reconnectAttemptRef.current++;
    reconnectTimerRef.current = setTimeout(() => {
      doConnectRef.current();
    }, reconnectDelay);
  }, [autoReconnect, reconnectDelay]);

  const doConnect = useCallback(() => {
    // Close old connection
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      wsRef.current.onopen = null;
      wsRef.current.close();
    }

    const wsUrl = url ?? getWsUrl();
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    manualCloseRef.current = false;
    setReadyState(WebSocket.CONNECTING);

    ws.onopen = () => {
      setReadyState(WebSocket.OPEN);
      reconnectAttemptRef.current = 0;
      setReconnectExhausted(false);
    };

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as WsMessage;
        onMessageRef.current(message);
      } catch (e) {
        console.error("[WebSocket] 消息解析失败:", e);
      }
    };

    ws.onclose = () => {
      setReadyState(WebSocket.CLOSED);
      wsRef.current = null;
      scheduleReconnect();
    };

    ws.onerror = (error) => {
      setLastError(error);
    };
  }, [url, scheduleReconnect]);

  // Keep doConnectRef in sync so scheduleReconnect always calls the latest version
  doConnectRef.current = doConnect;

  const connect = useCallback(() => {
    clearTimeout(reconnectTimerRef.current);
    manualCloseRef.current = false;
    reconnectAttemptRef.current = 0;
    setReconnectExhausted(false);
    doConnect();
  }, [doConnect]);

  const send = useCallback((data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const close = useCallback(() => {
    manualCloseRef.current = true;
    clearTimeout(reconnectTimerRef.current);
    reconnectAttemptRef.current = 0;
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      wsRef.current.onopen = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setReadyState(WebSocket.CLOSED);
  }, []);

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      manualCloseRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.onopen = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, []);

  return {
    send,
    readyState,
    isConnected: readyState === WebSocket.OPEN,
    reconnectExhausted,
    lastError,
    connect,
    close,
  };
}

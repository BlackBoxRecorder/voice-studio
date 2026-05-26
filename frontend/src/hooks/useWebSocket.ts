import { useRef, useEffect, useState, useCallback } from 'preact/hooks';
import type { WsMessage } from '../types';
import { WS_RECONNECT_DELAY } from '../config';

interface UseWebSocketOptions {
  onMessage: (msg: WsMessage) => void;
  autoReconnect?: boolean;
  reconnectDelay?: number;
}

interface UseWebSocketReturn {
  send: (data: unknown) => void;
  readyState: number;
  isConnected: boolean;
  lastError: Event | null;
  close: () => void;
  reconnect: () => void;
}

function getWsUrl(): string {
  const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
  return `${protocol}//${window.location.host}/ws/asr`;
}

export function useWebSocket(
  url: string | null,
  options: UseWebSocketOptions,
): UseWebSocketReturn {
  const { onMessage, autoReconnect = true, reconnectDelay = WS_RECONNECT_DELAY } =
    options;

  const wsRef = useRef<WebSocket | null>(null);
  const [readyState, setReadyState] = useState<number>(WebSocket.CONNECTING);
  const [lastError, setLastError] = useState<Event | null>(null);
  const manualCloseRef = useRef(false);
  const reconnectTimerRef = useRef<ReturnType<typeof setTimeout>>();
  const onMessageRef = useRef(onMessage);
  onMessageRef.current = onMessage;

  const connect = useCallback(() => {
    // Close old connection
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.onerror = null;
      wsRef.current.onmessage = null;
      wsRef.current.close();
    }

    const wsUrl = url ?? getWsUrl();
    const ws = new WebSocket(wsUrl);
    wsRef.current = ws;
    manualCloseRef.current = false;

    ws.onopen = () => setReadyState(WebSocket.OPEN);

    ws.onmessage = (event) => {
      try {
        const message = JSON.parse(event.data) as WsMessage;
        onMessageRef.current(message);
      } catch (e) {
        console.error('[WebSocket] 消息解析失败:', e);
      }
    };

    ws.onclose = () => {
      setReadyState(WebSocket.CLOSED);
      wsRef.current = null;
      if (!manualCloseRef.current && autoReconnect) {
        reconnectTimerRef.current = setTimeout(connect, reconnectDelay);
      }
    };

    ws.onerror = (error) => {
      setLastError(error);
    };
  }, [url, autoReconnect, reconnectDelay]);

  // Auto-connect on mount, reconnect on url change
  useEffect(() => {
    connect();
    return () => {
      manualCloseRef.current = true;
      clearTimeout(reconnectTimerRef.current);
      if (wsRef.current) {
        wsRef.current.onclose = null;
        wsRef.current.onerror = null;
        wsRef.current.onmessage = null;
        wsRef.current.close();
        wsRef.current = null;
      }
    };
  }, [connect]);

  const send = useCallback((data: unknown) => {
    if (wsRef.current?.readyState === WebSocket.OPEN) {
      wsRef.current.send(JSON.stringify(data));
    }
  }, []);

  const close = useCallback(() => {
    manualCloseRef.current = true;
    clearTimeout(reconnectTimerRef.current);
    if (wsRef.current) {
      wsRef.current.onclose = null;
      wsRef.current.close();
      wsRef.current = null;
    }
    setReadyState(WebSocket.CLOSED);
  }, []);

  const reconnect = useCallback(() => {
    manualCloseRef.current = false;
    connect();
  }, [connect]);

  return {
    send,
    readyState,
    isConnected: readyState === WebSocket.OPEN,
    lastError,
    close,
    reconnect,
  };
}

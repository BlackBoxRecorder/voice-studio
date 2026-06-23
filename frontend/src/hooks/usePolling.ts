import { useRef, useState, useCallback, useEffect } from "preact/hooks";

interface UsePollingOptions<T> {
  queryFn: () => Promise<{ status: string; data?: T }>;
  interval?: number;
  maxPolls?: number;
  enabled?: boolean;
  onSuccess: (result: { status: string; data?: T }) => void;
  onFailed?: (result: { status: string }) => void;
  onTimeout?: () => void;
  onProgress?: (pollCount: number, maxPolls: number) => void;
}

interface UsePollingReturn {
  pollCount: number;
  isPolling: boolean;
  cancel: () => void;
  restart: () => void;
}

export function usePolling<T>({
  queryFn,
  interval = 2000,
  maxPolls = 300,
  enabled = false,
  onSuccess,
  onFailed,
  onTimeout,
  onProgress,
}: UsePollingOptions<T>): UsePollingReturn {
  const [pollCount, setPollCount] = useState(0);
  const [isPolling, setIsPolling] = useState(false);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();
  const pollCountRef = useRef(0);
  const genRef = useRef(0);

  const queryFnRef = useRef(queryFn);
  const onSuccessRef = useRef(onSuccess);
  const onFailedRef = useRef(onFailed);
  const onTimeoutRef = useRef(onTimeout);
  const onProgressRef = useRef(onProgress);

  queryFnRef.current = queryFn;
  onSuccessRef.current = onSuccess;
  onFailedRef.current = onFailed;
  onTimeoutRef.current = onTimeout;
  onProgressRef.current = onProgress;

  const cancel = useCallback(() => {
    clearInterval(intervalRef.current);
    intervalRef.current = undefined;
    setIsPolling(false);
  }, []);

  const startPolling = useCallback(() => {
    cancel();
    pollCountRef.current = 0;
    setPollCount(0);
    setIsPolling(true);
    genRef.current++;

    intervalRef.current = setInterval(async () => {
      const currentGen = genRef.current;
      pollCountRef.current++;
      setPollCount(pollCountRef.current);

      if (pollCountRef.current >= maxPolls) {
        if (genRef.current !== currentGen) return;
        cancel();
        onTimeoutRef.current?.();
        return;
      }

      try {
        const result = await queryFnRef.current();
        if (genRef.current !== currentGen) return; // stale session, discard
        if (result.status === "SUCCEEDED") {
          cancel();
          onSuccessRef.current(result);
        } else if (result.status === "FAILED" || result.status === "UNKNOWN") {
          cancel();
          onFailedRef.current?.(result);
        } else {
          onProgressRef.current?.(pollCountRef.current, maxPolls);
        }
      } catch (err) {
        if (genRef.current !== currentGen) return; // ignore stale error
        console.error("[Polling] 查询失败:", err);
        // Continue polling
      }
    }, interval);
  }, [cancel, interval, maxPolls]);

  // Start/stop based on `enabled`
  useEffect(() => {
    if (enabled) {
      startPolling();
    } else {
      cancel();
    }
    return cancel;
  }, [enabled, startPolling, cancel]);

  return {
    pollCount,
    isPolling,
    cancel,
    restart: startPolling,
  };
}

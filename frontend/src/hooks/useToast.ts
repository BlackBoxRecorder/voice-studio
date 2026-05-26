import { useState, useCallback, useRef } from 'preact/hooks';

interface UseToastReturn {
  show: (message: string, duration?: number) => void;
  message: string | null;
  isVisible: boolean;
}

export function useToast(): UseToastReturn {
  const [message, setMessage] = useState<string | null>(null);
  const [isVisible, setIsVisible] = useState(false);
  const timerRef = useRef<ReturnType<typeof setTimeout>>();

  const show = useCallback((msg: string, duration = 3000) => {
    clearTimeout(timerRef.current);
    setMessage(msg);
    setIsVisible(true);
    timerRef.current = setTimeout(() => {
      setIsVisible(false);
    }, duration);
  }, []);

  return { show, message, isVisible };
}

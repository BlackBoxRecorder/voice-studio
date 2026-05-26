import { useRef, useEffect, useCallback } from 'preact/hooks';

interface UseAudioVisualizerOptions {
  analyser: AnalyserNode | null;
  active: boolean;
}

export function useAudioVisualizer({
  analyser,
  active,
}: UseAudioVisualizerOptions) {
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval>>();

  const setCanvasRef = useCallback((el: HTMLCanvasElement | null) => {
    canvasRef.current = el;
  }, []);

  useEffect(() => {
    if (!analyser || !active || !canvasRef.current) {
      // Clear canvas when inactive
      if (canvasRef.current) {
        const ctx = canvasRef.current.getContext('2d');
        if (ctx) {
          ctx.fillStyle = '#1f2937';
          ctx.fillRect(0, 0, canvasRef.current.width, canvasRef.current.height);
        }
      }
      clearInterval(intervalRef.current);
      return;
    }

    const canvas = canvasRef.current;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    const draw = () => {
      analyser.getByteFrequencyData(dataArray);
      const width = canvas.width;
      const height = canvas.height;

      ctx.fillStyle = '#1f2937';
      ctx.fillRect(0, 0, width, height);

      const barWidth = (width / bufferLength) * 2.5;
      let x = 0;

      for (let i = 0; i < bufferLength; i++) {
        const barHeight = (dataArray[i] / 255) * height * 0.8;
        const gradient = ctx.createLinearGradient(
          0,
          height - barHeight,
          0,
          height,
        );
        gradient.addColorStop(0, '#6366f1');
        gradient.addColorStop(1, '#8b5cf6');
        ctx.fillStyle = gradient;
        ctx.fillRect(x, height - barHeight, barWidth, barHeight);
        x += barWidth + 1;
      }
    };

    // 10fps
    intervalRef.current = setInterval(draw, 100);

    return () => {
      clearInterval(intervalRef.current);
    };
  }, [analyser, active]);

  // Handle resize
  useEffect(() => {
    const handleResize = () => {
      if (canvasRef.current?.parentElement) {
        canvasRef.current.width =
          canvasRef.current.parentElement.clientWidth - 4;
        canvasRef.current.height = 60;
      }
    };

    handleResize();
    window.addEventListener('resize', handleResize);
    return () => window.removeEventListener('resize', handleResize);
  }, []);

  return { canvasRef: setCanvasRef };
}

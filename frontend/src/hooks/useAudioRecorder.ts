import { useState, useRef, useCallback, useEffect } from 'preact/hooks';
import type { RecorderStatus } from '../types';
import { floatToInt16, int16ToBase64 } from '../utils';

interface UseAudioRecorderOptions {
  mode: 'realtime' | 'fileTranscription';
  onAudioData?: (base64: string) => void;
  onFileReady?: (blob: Blob) => void;
  onStart?: () => void;
}

interface UseAudioRecorderReturn {
  start: () => Promise<void>;
  pause: () => void;
  resume: () => void;
  stop: () => void;
  cancel: () => void;
  status: RecorderStatus;
  elapsedMs: number;
  analyserNode: AnalyserNode | null;
  error: string | null;
}

export function useAudioRecorder(
  options: UseAudioRecorderOptions,
): UseAudioRecorderReturn {
  const { mode, onAudioData, onFileReady, onStart } = options;

  const [status, setStatus] = useState<RecorderStatus>('idle');
  const [elapsedMs, setElapsedMs] = useState(0);
  const [error, setError] = useState<string | null>(null);
  const [analyserNode, setAnalyserNode] = useState<AnalyserNode | null>(null);

  const audioContextRef = useRef<AudioContext | null>(null);
  const mediaStreamRef = useRef<MediaStream | null>(null);
  const sourceRef = useRef<MediaStreamAudioSourceNode | null>(null);
  const processorRef = useRef<ScriptProcessorNode | null>(null);
  const mediaRecorderRef = useRef<MediaRecorder | null>(null);
  const startTimeRef = useRef<number>(0);
  const timerRef = useRef<ReturnType<typeof setInterval>>();
  const elapsedBeforePauseRef = useRef(0);
  const onAudioDataRef = useRef(onAudioData);
  const onFileReadyRef = useRef(onFileReady);
  const onStartRef = useRef(onStart);
  const modeRef = useRef(mode);
  const statusRef = useRef(status);

  onAudioDataRef.current = onAudioData;
  onFileReadyRef.current = onFileReady;
  onStartRef.current = onStart;
  modeRef.current = mode;
  statusRef.current = status;

  // Cleanup on unmount
  useEffect(() => {
    return () => {
      clearInterval(timerRef.current);
      mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
      processorRef.current?.disconnect();
      sourceRef.current?.disconnect();
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.onstop = null;
        recorder.stop();
      }
    };
  }, []);

  const startTimer = useCallback(() => {
    startTimeRef.current = Date.now() - elapsedBeforePauseRef.current;
    timerRef.current = setInterval(() => {
      setElapsedMs(Date.now() - startTimeRef.current);
    }, 100);
  }, []);

  const stopTimer = useCallback(() => {
    clearInterval(timerRef.current);
    timerRef.current = undefined;
  }, []);

  const getOrCreateAudioContext = useCallback(async (): Promise<AudioContext> => {
    let ctx = audioContextRef.current;
    if (!ctx || ctx.state === 'closed') {
      ctx = new (window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext)({
        sampleRate: 16000,
      });
      audioContextRef.current = ctx;
    } else if (ctx.state === 'suspended') {
      await ctx.resume();
    }
    return ctx;
  }, []);

  const start = useCallback(async () => {
    try {
      setError(null);
      const stream = await navigator.mediaDevices.getUserMedia({
        audio: {
          sampleRate: 16000,
          channelCount: 1,
          echoCancellation: true,
          noiseSuppression: true,
          autoGainControl: true,
        },
      });
      mediaStreamRef.current = stream;

      const ctx = await getOrCreateAudioContext();
      const source = ctx.createMediaStreamSource(stream);
      const analyser = ctx.createAnalyser();
      analyser.fftSize = 256;
      source.connect(analyser);
      sourceRef.current = source;
      setAnalyserNode(analyser);

      if (modeRef.current === 'realtime') {
        const processor = ctx.createScriptProcessor(4096, 1, 1);
        processor.onaudioprocess = (e) => {
          if (statusRef.current !== 'recording') return;
          const inputData = e.inputBuffer.getChannelData(0);
          const int16Data = floatToInt16(inputData);
          const base64Audio = int16ToBase64(int16Data);
          onAudioDataRef.current?.(base64Audio);
        };
        source.connect(processor);
        const gainNode = ctx.createGain();
        gainNode.gain.value = 0;
        processor.connect(gainNode);
        gainNode.connect(ctx.destination);
        processorRef.current = processor;
      } else {
        const mimeType = MediaRecorder.isTypeSupported('audio/webm')
          ? 'audio/webm'
          : 'audio/mp4';
        const recorder = new MediaRecorder(stream, { mimeType });
        const chunks: Blob[] = [];
        recorder.ondataavailable = (e) => {
          if (e.data.size > 0) chunks.push(e.data);
        };
        recorder.onstop = () => {
          const blob = new Blob(chunks, { type: mimeType });
          onFileReadyRef.current?.(blob);
        };
        recorder.start(100);
        mediaRecorderRef.current = recorder;
      }

      elapsedBeforePauseRef.current = 0;
      setStatus('recording');
      startTimer();
      onStartRef.current?.();
    } catch (e) {
      setError(e instanceof Error ? e.message : '启动录音失败');
    }
  }, [getOrCreateAudioContext, startTimer]);

  const pause = useCallback(() => {
    elapsedBeforePauseRef.current = Date.now() - startTimeRef.current;
    stopTimer();
    setStatus('paused');

    if (modeRef.current === 'realtime') {
      sourceRef.current?.disconnect(processorRef.current!);
    } else {
      if (mediaRecorderRef.current?.state === 'recording') {
        mediaRecorderRef.current.pause();
      }
    }
  }, [stopTimer]);

  const resume = useCallback(() => {
    setStatus('recording');
    if (modeRef.current === 'realtime') {
      sourceRef.current?.connect(processorRef.current!);
    } else {
      if (mediaRecorderRef.current?.state === 'paused') {
        mediaRecorderRef.current.resume();
      }
    }
    startTimer();
  }, [startTimer]);

  const cleanup = useCallback(() => {
    stopTimer();
    mediaStreamRef.current?.getTracks().forEach((t) => t.stop());
    mediaStreamRef.current = null;
    sourceRef.current?.disconnect();
    sourceRef.current = null;
    processorRef.current?.disconnect();
    processorRef.current = null;
    setAnalyserNode(null);
    setElapsedMs(0);
    elapsedBeforePauseRef.current = 0;
  }, [stopTimer]);

  const stop = useCallback(() => {
    const prevMode = modeRef.current;
    cleanup();
    setStatus('stopped');

    if (prevMode === 'realtime') {
      // Caller should send 'finish' via WS
    } else {
      const recorder = mediaRecorderRef.current;
      if (recorder && recorder.state !== 'inactive') {
        recorder.stop();
      }
    }
  }, [cleanup]);

  const cancel = useCallback(() => {
    const recorder = mediaRecorderRef.current;
    if (recorder && recorder.state !== 'inactive') {
      recorder.onstop = null;
      recorder.stop();
    }
    cleanup();
    setStatus('idle');
  }, [cleanup]);

  return {
    start,
    pause,
    resume,
    stop,
    cancel,
    status,
    elapsedMs,
    analyserNode,
    error,
  };
}

import {
  useState,
  useCallback,
  useRef,
  useMemo,
  useEffect,
} from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import { useWebSocketContext } from "../../context/WebSocketContext";
import { useAudioRecorder } from "../../hooks/useAudioRecorder";
import { usePolling } from "../../hooks/usePolling";
import type {
  RecognitionMode,
  TranscriptEntry,
  DisplayMode,
  WsMessage,
  PollingResult,
  TranscriptionResult,
} from "../../types";
import {
  normalizePunctuation,
  similarity,
  mergeTranscriptText,
  formatDuration,
} from "../../utils";
import { MAX_TRANSCRIPT_ENTRIES } from "../../config";
import { submitTranscription, queryTranscription } from "../../services/asr";
import { ModeSelector } from "./ModeSelector";
import { RecordControls } from "./RecordControls";
import { AudioVisualizer } from "../../components/AudioVisualizer";
import { TranscriptPanel } from "../../components/TranscriptPanel";

export function AsrPage() {
  const { toast } = useAppContext();

  const [mode, setMode] = useState<RecognitionMode>("realtime");

  const [transcriptData, setTranscriptData] = useState<TranscriptEntry[]>([]);
  const [displayMode, setDisplayMode] = useState<DisplayMode>("timestamp");
  const [interimText, setInterimText] = useState("");
  const [statusText, setStatusText] = useState("准备就绪");
  const [statusIndicatorClass, setStatusIndicatorClass] =
    useState("status-indicator");

  // Polling state for file transcription
  const [pollingEnabled, setPollingEnabled] = useState(false);
  const [pollingTaskId, setPollingTaskId] = useState<string | null>(null);

  // Ref for transcript dedup (avoid stale closures)
  const transcriptRef = useRef(transcriptData);
  transcriptRef.current = transcriptData;

  // ---- Transcript append with dedup ----
  const appendTranscript = useCallback((text: string) => {
    if (!text || text.trim() === "") return;
    text = normalizePunctuation(text.trim());

    const timestamp = new Date().toLocaleTimeString("zh-CN", {
      hour: "2-digit",
      minute: "2-digit",
      second: "2-digit",
    });

    setTranscriptData((prev) => {
      const data = [...prev];

      if (data.length > 0) {
        const lastItem = data[data.length - 1];
        if (lastItem.text === text) return data;

        // Check last 5 entries for prefix/suffix matches
        for (let i = data.length - 1; i >= Math.max(0, data.length - 5); i--) {
          const historyText = data[i].text;
          if (
            text.startsWith(historyText) &&
            text.length > historyText.length
          ) {
            data[i] = { ...data[i], text, timestamp };
            return data;
          }
          if (
            historyText.startsWith(text) &&
            historyText.length > text.length
          ) {
            return data;
          }
        }

        const sim = similarity(lastItem.text, text);
        if (sim > 0.8) {
          if (text.length > lastItem.text.length) {
            data[data.length - 1] = { ...lastItem, text, timestamp };
            return data;
          }
          return data;
        }
      }

      if (data.length >= MAX_TRANSCRIPT_ENTRIES) {
        data.shift();
      }
      data.push({ timestamp, text });
      return data;
    });
  }, []);

  // ---- WebSocket message handler ----
  const handleWsMessage = useCallback(
    (msg: WsMessage) => {
      if (msg.type === "asr_message" && msg.data) {
        const data = msg.data;
        switch (data.type) {
          case "session.created":
            setStatusText("已连接到语音识别服务");
            toast.show("已连接到语音识别服务");
            break;
          case "conversation.item.input_audio_transcription.text":
            if (data.text) setInterimText(data.text);
            break;
          case "conversation.item.input_audio_transcription.completed":
            if (data.transcript) {
              appendTranscript(data.transcript);
              setInterimText("");
            }
            break;
          case "input_audio_buffer.speech_started":
            setStatusText("检测到语音...");
            break;
          case "input_audio_buffer.speech_stopped":
            setStatusText("语音结束，识别中...");
            break;
          case "session.finished":
            setStatusText("识别完成");
            if (data.transcript) {
              appendTranscript(data.transcript);
            }
            break;
          case "error":
            setStatusText("识别错误");
            toast.show("错误: " + (data.error?.message || "识别服务错误"));
            break;
        }
        return;
      }

      switch (msg.type) {
        case "connected":
          setStatusText("已连接到语音识别服务");
          toast.show("已连接到语音识别服务");
          break;
        case "transcription_interim":
          if (msg.text) setInterimText(msg.text);
          break;
        case "transcription_final":
          if (msg.text) {
            appendTranscript(msg.text);
            setInterimText("");
          }
          break;
        case "speech_started":
          setStatusText("检测到语音...");
          break;
        case "speech_stopped":
          setStatusText("语音结束，识别中...");
          break;
        case "finished":
          setStatusText("识别完成");
          if (msg.transcript) appendTranscript(msg.transcript);
          break;
        case "error":
          setStatusText("识别错误");
          toast.show("错误: " + (msg.message || ""));
          break;
        case "disconnected":
          setStatusText("服务连接已断开");
          break;
      }
    },
    [appendTranscript, toast],
  );

  // ---- WebSocket (global) ----
  const ws = useWebSocketContext();
  const pendingRecordRef = useRef(false);
  const pendingResumeRef = useRef(false);

  // Register message handler (always up-to-date via ref pattern)
  useEffect(() => {
    ws.setOnMessage(handleWsMessage);
    return () => ws.setOnMessage(() => {});
  }, [ws.setOnMessage, handleWsMessage]);

  // Close WS connection when AsrPage unmounts
  useEffect(() => {
    return () => {
      ws.close();
    };
  }, [ws.close]);

  // Notify user when reconnect attempts exhausted
  useEffect(() => {
    if (ws.reconnectExhausted) {
      toast.show("连接失败，已达最大重连次数，请手动重试");
      setStatusText("连接失败");
      setStatusIndicatorClass("status-indicator error");
    }
  }, [ws.reconnectExhausted, toast]);

  // ---- Audio recorder ----
  const recorder = useAudioRecorder({
    mode,
    onAudioData: useCallback(
      (base64: string) => {
        ws.send({ type: "audio", audio: base64 });
      },
      [ws.send],
    ),
    onFileReady: useCallback(
      async (blob: Blob) => {
        try {
          setStatusText("正在上传音频...");
          setStatusIndicatorClass("status-indicator processing");
          const taskId = await submitTranscription(blob);
          setPollingTaskId(taskId);
          setPollingEnabled(true);
          setStatusText("正在识别中...");
        } catch (err) {
          setStatusText("识别失败");
          setStatusIndicatorClass("status-indicator error");
          toast.show(
            "识别失败: " + (err instanceof Error ? err.message : String(err)),
          );
        }
      },
      [toast],
    ),
    onStart: useCallback(() => {
      setTranscriptData([]);
      setInterimText("");
      if (mode === "realtime") {
        ws.send({ type: "start" });
      }
      setStatusText("正在录音...");
      setStatusIndicatorClass("status-indicator recording");
      toast.show("开始录音");
    }, [mode, ws.send, toast]),
  });

  // When WS connects and we're waiting to record or resume, proceed
  useEffect(() => {
    if (!ws.isConnected) return;
    if (pendingRecordRef.current) {
      pendingRecordRef.current = false;
      recorder.start();
    } else if (pendingResumeRef.current) {
      pendingResumeRef.current = false;
      ws.send({ type: "start" });
      recorder.resume();
      setStatusText("正在录音...");
      setStatusIndicatorClass("status-indicator recording");
      toast.show("继续录音");
    }
  }, [ws.isConnected, ws.send, recorder.start, toast]);

  // ---- Polling for file transcription ----
  usePolling<PollingResult>({
    enabled: pollingEnabled && !!pollingTaskId,
    queryFn: useCallback(
      () => queryTranscription(pollingTaskId!),
      [pollingTaskId],
    ),
    onSuccess: useCallback(
      (result) => {
        setPollingEnabled(false);
        setStatusText("识别完成");
        setStatusIndicatorClass("status-indicator success");

        if (result.data?.fetchError) {
          toast.show("识别结果获取失败: " + result.data.fetchError);
        }
        if (result.data?.transcription) {
          handleFileTranscriptionResult(result.data.transcription);
          toast.show("录音文件识别完成");
        }
      },
      [toast],
    ),
    onFailed: useCallback(() => {
      setPollingEnabled(false);
      setStatusText("识别失败");
      setStatusIndicatorClass("status-indicator error");
      toast.show("识别失败");
    }, [toast]),
    onTimeout: useCallback(() => {
      setPollingEnabled(false);
      setStatusText("识别超时");
      setStatusIndicatorClass("status-indicator error");
      toast.show("任务处理时间过长，请稍后手动查询");
    }, [toast]),
    onProgress: useCallback((pollCount: number) => {
      setStatusText(`正在识别中... (${pollCount * 2}s)`);
    }, []),
  });

  // ---- Handle file transcription result ----
  const handleFileTranscriptionResult = (
    transcriptionResult: TranscriptionResult,
  ) => {
    const transcription = transcriptionResult as unknown as Record<
      string,
      unknown
    >;
    setTranscriptData([]);
    const entries: TranscriptEntry[] = [];
    let parsed = false;

    // Format 1: transcripts array
    const transcripts = transcription.transcripts as
      | Array<Record<string, unknown>>
      | undefined;
    if (transcripts && Array.isArray(transcripts)) {
      transcripts.forEach((t) => {
        const sentences = t.sentences as
          | Array<Record<string, unknown>>
          | undefined;
        if (sentences && Array.isArray(sentences)) {
          sentences.forEach((s) => {
            const text = (s.text as string) || "";
            if (text.trim()) {
              entries.push({
                timestamp: formatDuration((s.begin_time as number) || 0),
                text: normalizePunctuation(text),
              });
            }
          });
          parsed = true;
        } else if (t.text) {
          entries.push({
            timestamp: formatDuration((t.begin_time as number) || 0),
            text: normalizePunctuation(t.text as string),
          });
          parsed = true;
        }
      });
    }

    // Format 2: sentences array
    const sentences = transcription.sentences as
      | Array<Record<string, unknown>>
      | undefined;
    if (!parsed && sentences && Array.isArray(sentences)) {
      sentences.forEach((s) => {
        const text = (s.text as string) || (s.content as string) || "";
        if (text.trim()) {
          entries.push({
            timestamp: formatDuration(
              (s.begin_time as number) || (s.start_time as number) || 0,
            ),
            text: normalizePunctuation(text),
          });
        }
      });
      parsed = true;
    }

    // Format 3: results array
    const results = transcription.results as
      | Array<Record<string, unknown>>
      | undefined;
    if (!parsed && results && Array.isArray(results)) {
      results.forEach((r) => {
        const text =
          (r.text as string) ||
          (r.transcript as string) ||
          (r.content as string) ||
          "";
        if (text.trim()) {
          entries.push({
            timestamp: formatDuration(
              (r.begin_time as number) || (r.start_time as number) || 0,
            ),
            text: normalizePunctuation(text),
          });
        }
      });
      parsed = true;
    }

    // Format 4: output nested
    const output = transcription.output as Record<string, unknown> | undefined;
    if (!parsed && output) {
      if (output.text) {
        entries.push({
          timestamp: "00:00:00",
          text: normalizePunctuation(output.text as string),
        });
        parsed = true;
      } else {
        const outSentences = output.sentences as
          | Array<Record<string, unknown>>
          | undefined;
        if (outSentences && Array.isArray(outSentences)) {
          outSentences.forEach((s) => {
            const text = (s.text as string) || (s.content as string) || "";
            if (text.trim()) {
              entries.push({
                timestamp: formatDuration(
                  (s.begin_time as number) || (s.start_time as number) || 0,
                ),
                text: normalizePunctuation(text),
              });
            }
          });
          parsed = true;
        }
      }
    }

    // Format 5: simple text
    if (
      !parsed &&
      transcription.text &&
      typeof transcription.text === "string"
    ) {
      entries.push({
        timestamp: "00:00:00",
        text: normalizePunctuation(transcription.text),
      });
      parsed = true;
    }

    if (!parsed) {
      try {
        entries.push({
          timestamp: "00:00:00",
          text: "【原始输出】\n" + JSON.stringify(transcription, null, 2),
        });
      } catch {
        toast.show("无法解析转写结果");
      }
    }

    setTranscriptData(entries);
  };

  // ---- Actions ----
  const handleStart = useCallback(async () => {
    if (recorder.status === "recording" || recorder.status === "paused") return;

    if (mode === "realtime") {
      if (ws.isConnected) {
        await recorder.start();
      } else {
        pendingRecordRef.current = true;
        ws.connect();
        toast.show("正在连接语音识别服务...");
      }
    } else {
      await recorder.start();
    }
  }, [mode, ws.isConnected, ws.connect, recorder, toast]);

  const handleStop = useCallback(() => {
    pendingRecordRef.current = false;
    pendingResumeRef.current = false;
    recorder.stop();
    if (mode === "realtime") {
      ws.send({ type: "finish" });
      ws.close();
      setStatusText("录音完成");
      toast.show("录音已停止");
    } else {
      setStatusText("录音完成，准备识别...");
      toast.show("录音完成，开始转写");
    }
  }, [recorder, mode, ws.send, ws.close, toast]);

  const handleCancel = useCallback(() => {
    pendingRecordRef.current = false;
    pendingResumeRef.current = false;
    recorder.cancel();
    if (mode === "realtime") {
      ws.close();
    }
    setStatusText("录音已取消");
    toast.show("录音已取消");
  }, [recorder, mode, ws.close, toast]);

  const handlePause = useCallback(() => {
    recorder.pause();
    setStatusText("已暂停");
    setStatusIndicatorClass("status-indicator paused");
    toast.show("录音已暂停");
  }, [recorder, toast]);

  const handleResume = useCallback(() => {
    if (mode === "realtime") {
      if (!ws.isConnected) {
        pendingResumeRef.current = true;
        ws.connect();
        toast.show("正在连接服务器，请稍候...");
        return; // 不在此处 resume，等 ws.isConnected 后在 useEffect 中处理
      }
      ws.send({ type: "start" });
    }
    recorder.resume();
    setStatusText("正在录音...");
    setStatusIndicatorClass("status-indicator recording");
    toast.show("继续录音");
  }, [recorder, mode, ws.isConnected, ws.connect, ws.send, toast]);

  const handleModeChange = useCallback(
    (newMode: RecognitionMode) => {
      if (recorder.status === "recording" || recorder.status === "paused") {
        recorder.stop();
      }
      pendingRecordRef.current = false;
      pendingResumeRef.current = false;
      ws.close();
      setPollingEnabled(false);
      setMode(newMode);
      toast.show(
        newMode === "realtime"
          ? "已切换到实时识别模式"
          : "已切换到录音后识别模式",
      );
    },
    [recorder, ws.close, toast],
  );

  const handleCopy = useCallback(async () => {
    if (transcriptData.length === 0) {
      toast.show("没有可复制的内容");
      return;
    }
    const textToCopy =
      displayMode === "timestamp"
        ? transcriptData
            .map((item) => `[${item.timestamp}] ${item.text}`)
            .join("\n")
        : mergeTranscriptText(transcriptData);

    try {
      await navigator.clipboard.writeText(textToCopy);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = textToCopy;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
    toast.show("已复制到剪贴板");
  }, [transcriptData, displayMode, toast]);

  const handleClear = useCallback(() => {
    if (transcriptData.length === 0) return;
    if (confirm("确定要清空所有转录内容吗？")) {
      setTranscriptData([]);
      setInterimText("");
      setPollingEnabled(false);
      toast.show("已清空");
    }
  }, [transcriptData, toast]);

  // ---- Computed stats ----
  const charCount = useMemo(
    () => mergeTranscriptText(transcriptData).length,
    [transcriptData],
  );
  const wordCount = useMemo(() => {
    const text = mergeTranscriptText(transcriptData).trim();
    return text ? text.split(/\s+/).filter((w) => w.length > 0).length : 0;
  }, [transcriptData]);

  const isRecording =
    recorder.status === "recording" || recorder.status === "paused";

  return (
    <div class="flex flex-col lg:flex-row gap-4 flex-grow">
      {/* Left panel */}
      <div class="lg:w-[340px] flex-shrink-0 space-y-3">
        <ModeSelector
          mode={mode}
          onModeChange={handleModeChange}
          disabled={isRecording}
        />
        <RecordControls
          status={recorder.status}
          mode={mode}
          elapsedMs={recorder.elapsedMs}
          statusText={statusText}
          statusIndicatorClass={statusIndicatorClass}
          onStart={handleStart}
          onPause={handlePause}
          onResume={handleResume}
          onStop={handleStop}
          onCancel={handleCancel}
        />
        <AudioVisualizer
          analyser={recorder.analyserNode}
          active={recorder.status === "recording"}
        />
      </div>

      {/* Right panel */}
      <div class="flex-grow flex flex-col min-h-[360px]">
        <TranscriptPanel
          data={transcriptData}
          displayMode={displayMode}
          onModeChange={setDisplayMode}
          onCopy={handleCopy}
          onClear={handleClear}
          interimText={interimText}
          charCount={charCount}
          wordCount={wordCount}
        />
      </div>
    </div>
  );
}

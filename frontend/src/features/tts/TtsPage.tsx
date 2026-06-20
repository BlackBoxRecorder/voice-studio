import { useState, useRef, useCallback } from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import {
  synthesizeBasic,
  synthesizeCustom,
  synthesizeFromSrt,
} from "../../services/tts";
import { VoiceSelector } from "./VoiceSelector";
import { TextInput } from "./TextInput";
import { SrtUploader } from "./SrtUploader";

type TtsMode = "text" | "srt";

export function TtsPage() {
  const { toast, customVoices } = useAppContext();

  const [ttsMode, setTtsMode] = useState<TtsMode>("text");
  const [voiceMode, setVoiceMode] = useState<"basic" | "custom">("basic");
  const [selectedVoice, setSelectedVoice] = useState("longanyang");
  const [language, setLanguage] = useState<"zh" | "en">("zh");
  const [text, setText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const audioRef = useRef<HTMLAudioElement>(null);
  const srtFileRef = useRef<File | null>(null);

  const handleSrtFileSelected = useCallback((file: File | null) => {
    srtFileRef.current = file;
  }, []);

  const handleTextSynthesize = async () => {
    if (!text) {
      toast.show("请输入文本");
      return;
    }
    if (!selectedVoice) {
      toast.show("请先选择或创建一个音色");
      return;
    }

    setIsProcessing(true);
    setStatusText("");
    try {
      const result =
        voiceMode === "basic"
          ? await synthesizeBasic(text, selectedVoice)
          : await synthesizeCustom(text, selectedVoice);

      if (result.audio_url) {
        setAudioSrc(result.audio_url);
        toast.show("合成成功");
        setTimeout(() => audioRef.current?.play(), 100);
      } else {
        toast.show("合成失败：未返回音频文件");
      }
    } catch (e) {
      toast.show("合成异常: " + (e instanceof Error ? e.message : String(e)));
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSrtSynthesize = async () => {
    if (!srtFileRef.current) {
      toast.show("请先上传 SRT 文件");
      return;
    }
    if (!selectedVoice) {
      toast.show("请先选择或创建一个音色");
      return;
    }

    setIsProcessing(true);
    setAudioSrc(null);
    setStatusText("正在解析 SRT 文件并合成语音...");

    try {
      const result = await synthesizeFromSrt(
        srtFileRef.current,
        selectedVoice,
        voiceMode,
      );

      if (result.success && result.output_file) {
        setAudioSrc(result.output_file);
        setStatusText(
          `合成完成 ✓ 共 ${result.segments_count} 个片段，` +
            `总时长 ${((result.total_duration_ms || 0) / 1000).toFixed(1)}s`,
        );
        toast.show("SRT 语音合成完成");
        setTimeout(() => audioRef.current?.play(), 100);
      } else {
        throw new Error(result.error || "合成失败，未返回有效结果");
      }
    } catch (err) {
      console.error("[SRT TTS] 合成失败:", err);
      setStatusText("合成失败");
      toast.show(
        "合成失败: " + (err instanceof Error ? err.message : String(err)),
      );
    } finally {
      setIsProcessing(false);
    }
  };

  const handleSynthesize = () => {
    if (ttsMode === "text") {
      handleTextSynthesize();
    } else {
      handleSrtSynthesize();
    }
  };

  const handleDownload = () => {
    if (!audioSrc) {
      toast.show("没有可下载的音频");
      return;
    }

    const a = document.createElement("a");
    a.href = audioSrc;
    a.download = ttsMode === "srt" ? "srt_synthesis.mp3" : "tts_output.mp3";
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    toast.show("音频已下载");
  };

  return (
    <div class="flex-grow space-y-4">
      {/* 模式切换 */}
      <div class="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
        <div class="flex items-center gap-4">
          <span class="text-sm font-medium text-gray-700">合成模式：</span>
          <div class="flex gap-2">
            <button
              onClick={() => setTtsMode("text")}
              class={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                ttsMode === "text"
                  ? "bg-primary-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              文本合成
            </button>
            <button
              onClick={() => setTtsMode("srt")}
              class={`px-4 py-1.5 rounded-lg text-sm font-medium transition-colors ${
                ttsMode === "srt"
                  ? "bg-primary-600 text-white"
                  : "bg-gray-100 text-gray-600 hover:bg-gray-200"
              }`}
            >
              SRT 字幕合成
            </button>
          </div>
        </div>
      </div>

      {/* 音色选择 */}
      <VoiceSelector
        mode={voiceMode}
        onModeChange={setVoiceMode}
        selectedVoice={selectedVoice}
        onSelectVoice={setSelectedVoice}
        customVoices={customVoices}
        language={language}
        onLanguageChange={setLanguage}
      />

      {/* 内容区 */}
      {ttsMode === "text" ? (
        <TextInput value={text} onChange={setText} />
      ) : (
        <SrtUploader onFileSelected={handleSrtFileSelected} />
      )}

      {/* 操作区 */}
      <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm">
        <div class="flex items-center gap-4">
          <button
            onClick={handleSynthesize}
            disabled={isProcessing}
            class="bg-primary-600 hover:bg-primary-700 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isProcessing ? "合成中..." : "合成语音"}
          </button>

          {ttsMode === "srt" && statusText && (
            <span class="text-xs text-gray-500">{statusText}</span>
          )}

          {audioSrc && (
            <>
              <div class="flex-grow">
                <audio
                  ref={audioRef}
                  src={audioSrc}
                  controls
                  class="w-full h-10"
                />
              </div>
              <button
                onClick={handleDownload}
                class="bg-gray-100 hover:bg-gray-200 text-gray-700 px-4 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2"
              >
                <svg
                  class="w-4 h-4"
                  fill="none"
                  stroke="currentColor"
                  viewBox="0 0 24 24"
                >
                  <path
                    stroke-linecap="round"
                    stroke-linejoin="round"
                    stroke-width="2"
                    d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
                  />
                </svg>
                下载
              </button>
            </>
          )}
        </div>
      </div>
    </div>
  );
}

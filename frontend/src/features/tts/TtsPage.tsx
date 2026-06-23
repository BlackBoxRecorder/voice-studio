import { useState, useRef, useCallback, useEffect } from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import {
  synthesizeBasic,
  synthesizeCustom,
  submitSrtTask,
  querySrtTaskStatus,
} from "../../services/tts";
import { usePolling } from "../../hooks/usePolling";
import { weightedCharCount } from "../../utils";
import { Modal } from "../../components/Modal";
import { VoiceSelector } from "./VoiceSelector";
import { TextInput } from "./TextInput";
import { SrtUploader } from "./SrtUploader";
import type { SrtTaskResultData } from "../../types";

type TtsMode = "text" | "srt";

export function TtsPage() {
  const { toast, customVoices, refreshCustomVoices } = useAppContext();

  const [ttsMode, setTtsMode] = useState<TtsMode>("text");
  const [voiceMode, setVoiceMode] = useState<"basic" | "custom">("basic");
  const [selectedVoice, setSelectedVoice] = useState("longanyang");
  const [language, setLanguage] = useState<"zh" | "en">("zh");
  const [text, setText] = useState("");
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const [statusText, setStatusText] = useState("");
  const [rate, setRate] = useState(1.0);
  const [instruction, setInstruction] = useState("");
  const [isGuideOpen, setIsGuideOpen] = useState(false);
  const audioRef = useRef<HTMLAudioElement>(null);
  const srtFileRef = useRef<File | null>(null);
  const [taskId, setTaskId] = useState<string | null>(null);
  const [srtProgress, setSrtProgress] = useState({ done: 0, total: 0 });
  const lastSrtErrorRef = useRef<string | undefined>(undefined);

  const handleSrtFileSelected = useCallback((file: File | null) => {
    srtFileRef.current = file;
  }, []);

  // 切换到自定义音色模式时自动刷新列表
  useEffect(() => {
    if (voiceMode === "custom") {
      refreshCustomVoices();
    }
  }, [voiceMode, refreshCustomVoices]);

  // ---- SRT 合成轮询 ----
  const srtPolling = usePolling<SrtTaskResultData>({
    queryFn: async () => {
      if (!taskId) throw new Error("no task");
      const res = await querySrtTaskStatus(taskId);
      // 更新进度显示
      if (res.progress) {
        setSrtProgress(res.progress);
        setStatusText(
          `合成中... ${res.progress.done}/${res.progress.total} 片段`,
        );
      }
      // 预存错误信息，供 onFailed 使用
      if (res.status === "FAILED" || res.status === "UNKNOWN") {
        lastSrtErrorRef.current = res.error;
      }
      return {
        status: res.status,
        data: res.result,
      };
    },
    interval: 2000,
    maxPolls: 900,
    enabled: false,
    onSuccess: (result) => {
      const r = result.data;
      if (r?.output_file) {
        setAudioSrc(r.output_file);
        setStatusText(
          `合成完成 ✓ 共 ${r.segments_count} 个片段，` +
            `总时长 ${((r.total_duration_ms || 0) / 1000).toFixed(1)}s`,
        );
        toast.show("SRT 语音合成完成");
        setTimeout(() => audioRef.current?.play(), 100);
      } else {
        setStatusText("合成失败");
        toast.show("合成失败：未返回有效结果");
      }
      setIsProcessing(false);
    },
    onFailed: () => {
      setStatusText("合成失败");
      toast.show("合成失败: " + (lastSrtErrorRef.current || "未知错误"));
      setIsProcessing(false);
    },
    onTimeout: () => {
      setStatusText("合成超时");
      toast.show("合成超时，请减少 SRT 片段数量后重试");
      setIsProcessing(false);
    },
    onProgress: () => {
      // 进度通过 queryFn 内部的 setSrtProgress 更新
    },
  });

  const MAX_TEXT_LENGTH = 20000;

  const handleTextSynthesize = async () => {
    if (!text) {
      toast.show("请输入文本");
      return;
    }
    if (text.length > MAX_TEXT_LENGTH) {
      toast.show(
        `文本过长，最多支持 ${MAX_TEXT_LENGTH} 字符，当前 ${text.length} 字符`,
      );
      return;
    }
    if (!selectedVoice) {
      toast.show("请先选择或创建一个音色");
      return;
    }

    setIsProcessing(true);
    setStatusText("");
    setAudioSrc(null);
    try {
      const result =
        voiceMode === "basic"
          ? await synthesizeBasic(text, selectedVoice, rate)
          : await synthesizeCustom(
              text,
              selectedVoice,
              instruction || undefined,
            );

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
    setStatusText("正在提交合成任务...");
    setSrtProgress({ done: 0, total: 0 });
    lastSrtErrorRef.current = undefined;

    try {
      // 步骤 1：提交任务，立即获得 task_id
      const { task_id } = await submitSrtTask(
        srtFileRef.current,
        selectedVoice,
        voiceMode,
        rate,
      );
      setTaskId(task_id);
      setStatusText("任务已提交，正在合成中...");

      // 步骤 2：启动轮询
      srtPolling.restart();
    } catch (err) {
      console.error("[SRT TTS] 任务提交失败:", err);
      setStatusText("提交失败");
      toast.show(
        "提交失败: " + (err instanceof Error ? err.message : String(err)),
      );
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
    <>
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

        {/* 音色选择 + 参数区 — 按音色模式条件渲染 */}
        {voiceMode === "basic" ? (
          <div class="flex gap-4 items-stretch">
            <div class="flex-1">
              <VoiceSelector
                mode={voiceMode}
                onModeChange={setVoiceMode}
                selectedVoice={selectedVoice}
                onSelectVoice={setSelectedVoice}
                customVoices={customVoices}
                language={language}
                onLanguageChange={setLanguage}
              />
            </div>
            <div class="w-80 flex-shrink-0 bg-white rounded-xl p-5 border border-gray-200 shadow-sm flex flex-col justify-between">
              <h3 class="text-sm font-semibold text-gray-700">语速调节</h3>
              <div class="flex items-center gap-3">
                <span class="text-xs text-gray-500">慢</span>
                <input
                  type="range"
                  min="0.5"
                  max="2.0"
                  step="0.1"
                  value={rate}
                  onInput={(e) =>
                    setRate(parseFloat((e.target as HTMLInputElement).value))
                  }
                  class="flex-grow h-2 bg-gray-200 rounded-lg appearance-none cursor-pointer accent-primary-500"
                />
                <span class="text-xs text-gray-500">快</span>
                <span class="text-sm font-medium text-primary-600 whitespace-nowrap">
                  {rate.toFixed(1)}x
                </span>
              </div>
            </div>
          </div>
        ) : (
          <>
            <VoiceSelector
              mode={voiceMode}
              onModeChange={setVoiceMode}
              selectedVoice={selectedVoice}
              onSelectVoice={setSelectedVoice}
              customVoices={customVoices}
              language={language}
              onLanguageChange={setLanguage}
            />
            <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm space-y-3">
              <h3 class="text-sm font-semibold text-gray-700 flex items-center gap-1.5">
                声音指令<span class="text-gray-400 font-normal">（可选）</span>
                <button
                  onClick={() => setIsGuideOpen(true)}
                  class="w-5 h-5 rounded-full border border-gray-300 text-gray-400 hover:text-primary-600 hover:border-primary-300 flex items-center justify-center text-[11px] leading-none transition-colors"
                  title="查看编写指南"
                >
                  ?
                </button>
              </h3>
              <textarea
                value={instruction}
                onInput={(e) =>
                  setInstruction((e.target as HTMLTextAreaElement).value)
                }
                placeholder="描述你想要的语音风格，如：沉稳的中年男性，语速缓慢，音色低沉有磁性，适合朗读新闻..."
                rows={3}
                class="w-full border border-gray-200 rounded-lg px-3 py-2.5 text-sm bg-white focus:border-primary-500 outline-none resize-none placeholder:text-gray-400"
              />
              <div class="flex items-center justify-between">
                <p class="text-xs text-gray-400">
                  通过自然语言描述声音风格，无需调整复杂参数
                </p>
                {(() => {
                  const cnt = weightedCharCount(instruction);
                  return (
                    <span
                      class={`text-xs font-medium ${
                        cnt > 100 ? "text-red-500" : "text-gray-400"
                      }`}
                    >
                      {cnt}/100 字符
                    </span>
                  );
                })()}
              </div>
            </div>
          </>
        )}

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
              <div class="flex items-center gap-3">
                {srtProgress.total > 0 && (
                  <div class="w-32 h-2 bg-gray-200 rounded-full overflow-hidden flex-shrink-0">
                    <div
                      class="h-full bg-primary-500 rounded-full transition-all duration-300"
                      style={{
                        width: `${(srtProgress.done / srtProgress.total) * 100}%`,
                      }}
                    />
                  </div>
                )}
                <span class="text-xs text-gray-500">{statusText}</span>
              </div>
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

      <Modal
        isOpen={isGuideOpen}
        onClose={() => setIsGuideOpen(false)}
        title="声音指令编写指南"
      >
        <div class="text-sm text-gray-600 space-y-3">
          <div>
            <p class="font-semibold text-gray-700 mb-1">核心原则</p>
            <ul class="list-disc pl-4 space-y-0.5">
              <li>具体而非模糊：用"低沉""清脆""语速偏快"，避免"好听""普通"</li>
              <li>多维而非单一：组合性别、年龄、情感等多个维度</li>
              <li>客观而非主观：聚焦声音的物理和感知特征</li>
              <li>原创而非模仿：禁止模仿特定人物</li>
              <li>简洁而非冗余：确保每个词都有明确作用</li>
            </ul>
          </div>
          <div>
            <p class="font-semibold text-gray-700 mb-1">描述维度</p>
            <p>性别 / 年龄 / 音调 / 语速 / 情感 / 特点 / 用途</p>
          </div>
          <div>
            <p class="font-semibold text-gray-700 mb-1">示例</p>
            <ul class="list-disc pl-4 space-y-0.5">
              <li>
                年轻活泼的女性声音，语速较快，带有明显的上扬语调，适合介绍时尚产品
              </li>
              <li>
                沉稳的中年男性，语速缓慢，音色低沉有磁性，适合朗读新闻或纪录片解说
              </li>
              <li>温柔知性的女性，30 岁左右，语调平和，适合有声书朗读</li>
              <li>
                可爱的儿童声音，大约 8 岁女孩，说话略带稚气，适合动画角色配音
              </li>
              <li>标准播音风格：吐字清晰精准，字正腔圆</li>
            </ul>
          </div>
        </div>
      </Modal>
    </>
  );
}

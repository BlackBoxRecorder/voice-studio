import { useState, useRef, useCallback } from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import { alignSubtitle } from "../../services/subtitle";
import { AudioUploader } from "./AudioUploader";
import { TextUploader } from "./TextUploader";
import { SubtitlePreview } from "./SubtitlePreview";

export function SubtitlePage() {
  const { toast } = useAppContext();

  const [textLines, setTextLines] = useState<string[]>([]);
  const [showTextUpload, setShowTextUpload] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [statusText, setStatusText] = useState("");
  const [statusClass, setStatusClass] = useState("");
  const [srtContent, setSrtContent] = useState<string | null>(null);
  const [plainText, setPlainText] = useState<string | null>(null);
  const [resultTab, setResultTab] = useState<"text" | "srt">("srt");
  const [diarization, setDiarization] = useState(false);
  const [speakerFirst, setSpeakerFirst] = useState("");
  const [speakerSecond, setSpeakerSecond] = useState("");
  const [mergeSpeaker, setMergeSpeaker] = useState(false);
  const audioFileRef = useRef<File | null>(null);

  const handleAudioSelected = useCallback((file: File | null) => {
    audioFileRef.current = file;
    setSrtContent(null);
    setPlainText(null);
    setStatusText("");
    setStatusClass("");
  }, []);

  const handleTextLoaded = useCallback((lines: string[]) => {
    setTextLines(lines);
  }, []);

  const handleAlign = async () => {
    if (!audioFileRef.current) {
      toast.show("请先选择音频文件");
      return;
    }

    setIsProcessing(true);
    setSrtContent(null);
    setPlainText(null);
    setStatusClass("status-indicator processing");
    setStatusText("正在提交 Fun-ASR 转写任务...");

    const startTime = Date.now();
    const progressInterval = setInterval(() => {
      const elapsed = Math.floor((Date.now() - startTime) / 1000);
      setStatusText(`正在等待 Fun-ASR 转写完成... (${elapsed}s)`);
    }, 1000);

    try {
      // 冲突检测
      if (textLines.length > 0 && diarization) {
        toast.show("已上传参考文案，说话人分离将自动禁用");
      }

      const result = await alignSubtitle(
        audioFileRef.current,
        textLines.length > 0 ? textLines : undefined,
        diarization,
        mergeSpeaker,
        speakerFirst,
        speakerSecond,
      );
      if (result.success && result.srt_content) {
        setSrtContent(result.srt_content);
        setPlainText(result.plain_text || null);
        setStatusText("字幕生成完成 ✓");
        setStatusClass("status-indicator success");
        if (result.warnings && result.warnings.length > 0) {
          const indices = result.warnings.map((i) => i + 1).join("、");
          toast.show(`以下字幕时间戳异常，请检查：第 ${indices} 条`);
        } else {
          toast.show("字幕生成完成");
        }
      } else {
        throw new Error(result.error || "字幕生成失败，未返回有效结果");
      }
    } catch (err) {
      console.error("[Subtitle] 字幕生成失败:", err);
      setStatusText("字幕生成失败");
      setStatusClass("status-indicator error");
      toast.show(
        "字幕生成失败: " + (err instanceof Error ? err.message : String(err)),
      );
    } finally {
      clearInterval(progressInterval);
      setIsProcessing(false);
    }
  };

  const handleDownload = () => {
    if (!srtContent) {
      toast.show("没有可下载的字幕数据，请先执行对齐");
      return;
    }

    let filename = "subtitle.srt";
    if (audioFileRef.current) {
      const baseName = audioFileRef.current.name.replace(/\.[^/.]+$/, "");
      filename = baseName + ".srt";
    }

    // UTF-8 BOM for Windows compatibility
    const bom = new Uint8Array([0xef, 0xbb, 0xbf]);
    const blob = new Blob([bom, srtContent], {
      type: "text/plain;charset=utf-8",
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
    toast.show("SRT 文件已下载");
  };

  return (
    <div class="flex-grow space-y-4">
      {/* 上传区 - 音频上传全宽 */}
      <AudioUploader onFileSelected={handleAudioSelected} />

      {/* 参考文案折叠区（可选） */}
      <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
        <button
          onClick={() => setShowTextUpload(!showTextUpload)}
          class="w-full flex items-center justify-between px-4 py-3 hover:bg-gray-50 transition-colors"
        >
          <div class="flex items-center gap-2">
            <span class="text-sm font-medium text-gray-700">参考文案</span>
            <span class="text-xs text-gray-400 bg-gray-100 px-1.5 py-0.5 rounded">
              可选
            </span>
          </div>
          <svg
            class={`w-4 h-4 text-gray-400 transition-transform ${showTextUpload ? "rotate-180" : ""}`}
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M19 9l-7 7-7-7"
            />
          </svg>
        </button>
        {showTextUpload && (
          <div class="px-4 pb-4">
            <TextUploader onTextLoaded={handleTextLoaded} />
          </div>
        )}
      </div>

      {/* 操作区 */}
      <div class="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
        <div class="flex items-center gap-4 mb-4">
          <button
            onClick={handleAlign}
            disabled={isProcessing}
            class="bg-primary-600 hover:bg-primary-700 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-colors flex items-center gap-2 disabled:opacity-50 disabled:cursor-not-allowed"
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
                d="M7 8h10M7 12h4m1 8l-4-4H5a2 2 0 01-2-2V6a2 2 0 012-2h14a2 2 0 012 2v8a2 2 0 01-2 2h-3l-4 4z"
              />
            </svg>
            开始生成字幕
          </button>
          <div class="flex items-center gap-2">
            {statusText && <div class={statusClass} />}
            <span class="text-xs text-gray-500">{statusText}</span>
          </div>
        </div>

        {/* 说话人分离选项 */}
        <div class="border-t border-gray-100 pt-4 space-y-3">
          <label class="flex items-center gap-3 cursor-pointer">
            <input
              type="checkbox"
              checked={diarization}
              onChange={(e) =>
                setDiarization((e.target as HTMLInputElement).checked)
              }
              class="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
            />
            <span class="text-sm text-gray-700">启用说话人分离</span>
          </label>
          {diarization && (
            <div class="grid grid-cols-2 gap-3 ml-7">
              <div>
                <label class="block text-xs text-gray-500 mb-1">
                  说话人 1 名称
                </label>
                <input
                  type="text"
                  value={speakerFirst}
                  onInput={(e) =>
                    setSpeakerFirst((e.target as HTMLInputElement).value)
                  }
                  placeholder="如：主持人"
                  class="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
              <div>
                <label class="block text-xs text-gray-500 mb-1">
                  说话人 2 名称
                </label>
                <input
                  type="text"
                  value={speakerSecond}
                  onInput={(e) =>
                    setSpeakerSecond((e.target as HTMLInputElement).value)
                  }
                  placeholder="如：嘉宾"
                  class="w-full px-3 py-1.5 text-sm border border-gray-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-primary-400"
                />
              </div>
            </div>
          )}
          {diarization && (
            <label class="flex items-center gap-3 cursor-pointer ml-7">
              <input
                type="checkbox"
                checked={mergeSpeaker}
                onChange={(e) =>
                  setMergeSpeaker((e.target as HTMLInputElement).checked)
                }
                class="w-4 h-4 text-primary-600 rounded border-gray-300 focus:ring-primary-500"
              />
              <span class="text-sm text-gray-600">
                合并同一说话人的连续句子
              </span>
            </label>
          )}
        </div>
      </div>

      {/* 结果区 */}
      {srtContent && (
        <SubtitlePreview
          srtContent={srtContent}
          plainText={plainText}
          activeTab={resultTab}
          onTabChange={setResultTab}
          onDownload={handleDownload}
        />
      )}
    </div>
  );
}

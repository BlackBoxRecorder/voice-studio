import { useState, useCallback } from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import { uploadFile } from "../../services/upload";
import { enrollVoice, getVoiceStatus } from "../../services/voice-enroll";
import { usePolling } from "../../hooks/usePolling";
import { FileDropZone } from "../../components/FileDropZone";

interface EnrollFormProps {
  onEnrollComplete: () => void;
}

export function EnrollForm({ onEnrollComplete }: EnrollFormProps) {
  const { toast } = useAppContext();
  const [file, setFile] = useState<File | null>(null);
  const [prefix, setPrefix] = useState("myvoice");
  const [isProcessing, setIsProcessing] = useState(false);
  const [buttonLabel, setButtonLabel] = useState("上传并克隆音色");

  // 轮询状态
  const [pollingVoiceId, setPollingVoiceId] = useState<string | null>(null);

  const prefixValid = /^[a-zA-Z0-9]+$/.test(prefix) && prefix.length < 10;

  const handleFileSelect = useCallback((f: File) => {
    setFile(f);
  }, []);

  // 前端驱动的轮询：每 2 秒查一次，最多 20 次（共 40 秒）
  usePolling({
    queryFn: () => getVoiceStatus(pollingVoiceId!),
    interval: 2000,
    maxPolls: 20,
    enabled: !!pollingVoiceId,
    onSuccess: () => {
      toast.show("音色克隆成功！");
      setFile(null);
      setPollingVoiceId(null);
      setIsProcessing(false);
      setButtonLabel("上传并克隆音色");
      onEnrollComplete();
    },
    onFailed: (result) => {
      toast.show("音色克隆失败: " + (result.status || "未知原因"));
      setPollingVoiceId(null);
      setIsProcessing(false);
      setButtonLabel("上传并克隆音色");
    },
    onTimeout: () => {
      toast.show("音色克隆超时，请稍后在音色列表中查看状态");
      setPollingVoiceId(null);
      setIsProcessing(false);
      setButtonLabel("上传并克隆音色");
    },
    onProgress: (count, max) => {
      setButtonLabel(`正在克隆中... (${count}/${max})`);
    },
  });

  const handleEnroll = async () => {
    if (!prefixValid) return;
    if (!file) {
      toast.show("请先选择参考音频文件");
      return;
    }

    setIsProcessing(true);
    try {
      setButtonLabel("正在上传...");
      const audioUrl = await uploadFile(file);

      setButtonLabel("正在创建音色...");
      const result = await enrollVoice(audioUrl, prefix, "cosyvoice-v3.5-plus");

      // 启动前端轮询
      setPollingVoiceId(result.voice_id);
    } catch (e) {
      toast.show("异常: " + (e instanceof Error ? e.message : String(e)));
      setIsProcessing(false);
      setButtonLabel("上传并克隆音色");
    }
  };

  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm space-y-4">
      <h3 class="text-sm font-semibold text-gray-700">上传参考音频</h3>

      <FileDropZone
        onFileSelected={handleFileSelect}
        label="点击选择或拖拽音频文件"
        accept="audio/*"
        fileName={file?.name || null}
        isActive={!!file}
      />

      <div class="flex flex-col gap-2">
        <div class="flex flex-wrap items-center gap-3">
          <span class="text-sm font-medium text-gray-600 whitespace-nowrap">
            音色名称:
          </span>
          <input
            type="text"
            value={prefix}
            onInput={(e) => setPrefix((e.target as HTMLInputElement).value)}
            class="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:border-primary-500 outline-none w-40"
          />
          <button
            onClick={handleEnroll}
            disabled={!prefixValid || isProcessing}
            class="bg-primary-600 hover:bg-primary-700 text-white px-6 py-2 rounded-lg text-sm font-medium transition-colors whitespace-nowrap disabled:opacity-50 disabled:cursor-not-allowed"
          >
            {buttonLabel}
          </button>
        </div>
        {!prefixValid && (
          <span class="text-red-500 text-xs">
            只允许字母和数字，且长度需小于10位
          </span>
        )}
      </div>
    </div>
  );
}

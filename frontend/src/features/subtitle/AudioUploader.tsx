import { useState, useCallback } from "preact/hooks";
import { useAppContext } from "../../context/AppContext";
import { MAX_FILE_SIZE } from "../../config";
import { formatFileSize } from "../../utils";
import { setupDragAndDrop } from "../../utils";
import { useRef, useEffect } from "preact/hooks";

const ALLOWED_EXTENSIONS = [
  ".mp3",
  ".wav",
  ".m4a",
  ".ogg",
  ".aac",
  ".flac",
  ".webm",
];

interface AudioUploaderProps {
  onFileSelected: (file: File | null) => void;
}

export function AudioUploader({ onFileSelected }: AudioUploaderProps) {
  const { toast } = useAppContext();
  const [fileName, setFileName] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      const ext = "." + file.name.split(".").pop()?.toLowerCase();
      if (!ALLOWED_EXTENSIONS.includes(ext)) {
        toast.show("不支持的文件格式，请选择 mp3/wav/m4a/ogg/aac/flac/webm");
        return;
      }
      if (file.size > MAX_FILE_SIZE) {
        toast.show("文件大小超过 100MB 限制");
        return;
      }
      setFileName(`${file.name} (${formatFileSize(file.size)})`);
      setIsActive(true);
      onFileSelected(file);
    },
    [onFileSelected, toast],
  );

  useEffect(() => {
    if (!dropZoneRef.current || !fileInputRef.current) return;
    return setupDragAndDrop(
      dropZoneRef.current,
      fileInputRef.current,
      handleFile,
    );
  }, [handleFile]);

  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm flex flex-col h-full">
      <h3 class="text-sm font-semibold text-gray-700 mb-4">上传音频文件</h3>
      <div class="flex-grow">
        <input
          ref={fileInputRef}
          type="file"
          class="hidden"
          accept=".mp3,.wav,.m4a,.ogg,.aac,.flac,.webm"
        />
        <div
          ref={dropZoneRef}
          class={`border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer hover:border-primary-400 transition-colors bg-white h-full ${isActive ? "file-zone-active" : ""}`}
        >
          <svg
            class="w-8 h-8 text-gray-400 mb-2"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M7 16a4 4 0 01-.88-7.903A5 5 0 1115.9 6L16 6a5 5 0 011 9.9M15 13l-3-3m0 0l-3 3m3-3v12"
            />
          </svg>
          <span class="text-sm text-gray-500">
            {fileName || "点击选择或拖拽音频文件"}
          </span>
          <span class="text-xs text-gray-400 mt-1">
            支持 mp3/wav/m4a/ogg/aac/flac/webm，最大 100MB
          </span>
        </div>
      </div>
    </div>
  );
}

import { useState, useCallback, useRef, useEffect } from 'preact/hooks';
import { useAppContext } from '../../context/AppContext';
import { setupDragAndDrop } from '../../utils';

interface SrtUploaderProps {
  onFileSelected: (file: File | null) => void;
}

export function SrtUploader({ onFileSelected }: SrtUploaderProps) {
  const { toast } = useAppContext();
  const [fileName, setFileName] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      const ext = '.' + file.name.split('.').pop()?.toLowerCase();
      if (ext !== '.srt') {
        toast.show('不支持的文件格式，请选择 .srt 文件');
        return;
      }
      // SRT 文件通常很小，限制 1MB
      if (file.size > 1024 * 1024) {
        toast.show('SRT 文件大小超过 1MB 限制');
        return;
      }
      setFileName(file.name);
      setIsActive(true);
      onFileSelected(file);
    },
    [onFileSelected, toast],
  );

  const handleClick = useCallback(() => {
    fileInputRef.current?.click();
  }, []);

  const handleInputChange = useCallback(
    (e: Event) => {
      const input = e.target as HTMLInputElement;
      const file = input.files?.[0];
      if (file) {
        handleFile(file);
      }
    },
    [handleFile],
  );

  useEffect(() => {
    if (!dropZoneRef.current || !fileInputRef.current) return;
    return setupDragAndDrop(dropZoneRef.current, fileInputRef.current, handleFile);
  }, [handleFile]);

  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm">
      <h3 class="text-sm font-semibold text-gray-700 mb-4">上传 SRT 字幕文件</h3>
      <div>
        <input
          ref={fileInputRef}
          type="file"
          class="hidden"
          accept=".srt"
          onChange={handleInputChange}
        />
        <div
          ref={dropZoneRef}
          onClick={handleClick}
          class={`border-2 border-dashed border-gray-300 rounded-lg p-6 flex flex-col items-center justify-center cursor-pointer hover:border-primary-400 transition-colors bg-white ${isActive ? 'file-zone-active' : ''}`}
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
              d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
            />
          </svg>
          <span class="text-sm text-gray-500">
            {fileName || '点击选择或拖拽 SRT 文件'}
          </span>
          <span class="text-xs text-gray-400 mt-1">
            支持 .srt 格式，最大 1MB
          </span>
        </div>
      </div>
    </div>
  );
}
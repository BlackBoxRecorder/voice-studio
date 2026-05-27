import { useState, useCallback, useRef, useEffect } from 'preact/hooks';
import { useAppContext } from '../../context/AppContext';
import { setupDragAndDrop } from '../../utils';

interface TextUploaderProps {
  onTextLoaded: (lines: string[]) => void;
}

export function TextUploader({ onTextLoaded }: TextUploaderProps) {
  const { toast } = useAppContext();
  const [fileName, setFileName] = useState<string | null>(null);
  const [isActive, setIsActive] = useState(false);
  const [previewLines, setPreviewLines] = useState<string[] | null>(null);
  const [totalLines, setTotalLines] = useState(0);
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleFile = useCallback(
    (file: File) => {
      if (!file.name.toLowerCase().endsWith('.txt')) {
        toast.show('请选择 .txt 文本文件');
        return;
      }
      if (file.size > 5 * 1024 * 1024) {
        toast.show('文本文件大小超过 5MB 限制');
        return;
      }

      setFileName(file.name);
      setIsActive(true);

      const reader = new FileReader();
      reader.onload = (e) => {
        const content = e.target?.result as string;
        const lines = content
          .split('\n')
          .map((l) => l.trim())
          .filter((l) => l.length > 0);
        setTotalLines(lines.length);
        setPreviewLines(lines.slice(0, 10));
        onTextLoaded(lines);
      };
      reader.onerror = () => {
        toast.show('读取文本文件失败');
        setFileName(null);
        setIsActive(false);
      };
      reader.readAsText(file, 'UTF-8');
    },
    [onTextLoaded, toast],
  );

  useEffect(() => {
    if (!dropZoneRef.current || !fileInputRef.current) return;
    return setupDragAndDrop(dropZoneRef.current, fileInputRef.current, handleFile);
  }, [handleFile]);

  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm flex flex-col h-full">
      <div class="flex items-center justify-between mb-4">
        <h3 class="text-sm font-semibold text-gray-700">
          上传文案文本 <span class="text-red-500">*</span>
        </h3>
        <span class="text-xs text-gray-400">每行对应一条字幕</span>
      </div>
      <div class={previewLines ? 'flex-shrink-0' : 'flex-grow'}>
        <input
          ref={fileInputRef}
          type="file"
          class="hidden"
          accept=".txt"
        />
        <div
          ref={dropZoneRef}
          class={`border-2 border-dashed border-gray-300 rounded-lg p-4 flex items-center justify-center cursor-pointer hover:border-primary-400 transition-colors bg-white ${previewLines ? '' : 'h-full'} ${isActive ? 'file-zone-active' : ''}`}
        >
          <svg
            class="w-5 h-5 text-gray-400 mr-2"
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
            {fileName || '点击选择或拖拽文本文件 (.txt)'}
          </span>
        </div>
      </div>
      {previewLines && (
        <div class="flex-grow mt-3 bg-gray-50 rounded-lg border border-gray-200 p-3 max-h-48 overflow-y-auto">
          <div class="text-xs text-gray-600 leading-relaxed whitespace-pre-line">
            {previewLines.map((line, i) => `${i + 1}. ${line}`).join('\n')}
            {totalLines > 10 ? `\n... 共 ${totalLines} 行` : `\n\n共 ${totalLines} 行`}
          </div>
        </div>
      )}
    </div>
  );
}

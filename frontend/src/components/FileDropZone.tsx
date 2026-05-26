import { useRef, useEffect } from 'preact/hooks';
import { setupDragAndDrop } from '../utils';

interface FileDropZoneProps {
  onFileSelected: (file: File) => void;
  label: string;
  sublabel?: string;
  accept?: string;
  fileName?: string | null;
  isActive?: boolean;
}

export function FileDropZone({
  onFileSelected,
  label,
  sublabel,
  accept,
  fileName,
  isActive,
}: FileDropZoneProps) {
  const dropZoneRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!dropZoneRef.current || !fileInputRef.current) return;
    return setupDragAndDrop(
      dropZoneRef.current,
      fileInputRef.current,
      onFileSelected,
    );
  }, [onFileSelected]);

  return (
    <div>
      <input
        ref={fileInputRef}
        type="file"
        class="hidden"
        accept={accept}
      />
      <div
        ref={dropZoneRef}
        class={`border-2 border-dashed border-gray-300 rounded-lg p-4 flex items-center justify-center cursor-pointer hover:border-primary-400 transition-colors bg-white ${isActive ? 'file-zone-active' : ''}`}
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
            d="M9 19V6l12-3v13M9 19c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zm12-3c0 1.105-1.343 2-3 2s-3-.895-3-2 1.343-2 3-2 3 .895 3 2zM9 10l12-3"
          />
        </svg>
        <span class="text-sm text-gray-500 truncate max-w-xs">
          {fileName || label}
        </span>
      </div>
      {sublabel && (
        <span class="text-xs text-gray-400 mt-1 block">{sublabel}</span>
      )}
    </div>
  );
}

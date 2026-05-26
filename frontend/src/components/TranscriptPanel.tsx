import type { TranscriptEntry, DisplayMode } from '../types';
import { mergeTranscriptText } from '../utils';

interface TranscriptPanelProps {
  data: TranscriptEntry[];
  displayMode: DisplayMode;
  onModeChange: (mode: DisplayMode) => void;
  onCopy: () => void;
  onClear: () => void;
  interimText: string;
  charCount: number;
  wordCount: number;
}

export function TranscriptPanel({
  data,
  displayMode,
  onModeChange,
  onCopy,
  onClear,
  interimText,
  charCount,
  wordCount,
}: TranscriptPanelProps) {
  return (
    <div class="bg-white rounded-xl border border-gray-200 flex flex-col flex-grow shadow-sm">
      {/* Header */}
      <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <h2 class="text-sm font-semibold text-gray-700">转录文字</h2>
        <div class="flex items-center gap-2">
          <div class="flex bg-gray-100 rounded-md p-0.5">
            <button
              onClick={() => onModeChange('timestamp')}
              class={`display-mode-btn px-2.5 py-1 rounded text-xs font-medium transition-all ${
                displayMode === 'timestamp' ? 'active' : ''
              }`}
            >
              时间戳
            </button>
            <button
              onClick={() => onModeChange('paragraph')}
              class={`display-mode-btn px-2.5 py-1 rounded text-xs font-medium transition-all ${
                displayMode === 'paragraph' ? 'active' : ''
              }`}
            >
              段落
            </button>
          </div>
          <button
            onClick={onCopy}
            disabled={data.length === 0}
            class="text-xs text-gray-400 hover:text-primary-600 px-2 py-1 rounded transition-colors disabled:opacity-40"
          >
            复制
          </button>
          <button
            onClick={onClear}
            class="text-xs text-gray-400 hover:text-red-500 px-2 py-1 rounded transition-colors"
          >
            清空
          </button>
        </div>
      </div>

      {/* Content */}
      <div class="flex-grow overflow-y-auto p-4 transcript-container">
        <div class="text-sm text-gray-700 leading-relaxed">
          {displayMode === 'timestamp' ? (
            data.map((item, i) => (
              <div key={i} class="transcript-paragraph">
                <span class="timestamp">[{item.timestamp}]</span>{' '}
                {item.text}
              </div>
            ))
          ) : (
            <div class="transcript-paragraph paragraph-mode">
              {mergeTranscriptText(data)}
            </div>
          )}
        </div>
        {interimText && (
          <div class="text-sm text-gray-400 italic">{interimText}</div>
        )}
      </div>

      {/* Stats */}
      <div class="flex items-center justify-between px-4 py-2 border-t border-gray-100 text-xs text-gray-400">
        <span>{charCount} 字符</span>
        <span>{wordCount} 词</span>
      </div>
    </div>
  );
}

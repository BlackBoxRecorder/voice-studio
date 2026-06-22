import { formatDuration } from "../../utils";
import type { RecorderStatus, RecognitionMode } from "../../types";

interface RecordControlsProps {
  status: RecorderStatus;
  mode: RecognitionMode;
  elapsedMs: number;
  statusText: string;
  statusIndicatorClass: string;
  onStart: () => void;
  onPause: () => void;
  onResume: () => void;
  onStop: () => void;
  onCancel: () => void;
}

export function RecordControls({
  status,
  mode,
  elapsedMs,
  statusText,
  statusIndicatorClass,
  onStart,
  onPause,
  onResume,
  onStop,
  onCancel,
}: RecordControlsProps) {
  const isRecording = status === "recording";
  const isPaused = status === "paused";
  const isIdle = status === "idle" || status === "stopped";
  const showCancel = mode === "fileTranscription" && !isIdle;

  return (
    <div class="bg-white rounded-xl p-4 border border-gray-200 shadow-sm space-y-3">
      <div class="flex items-center space-x-2">
        <div class={statusIndicatorClass} />
        <span class="text-xs text-gray-500">{statusText}</span>
      </div>

      <div class="text-2xl font-mono text-center text-gray-700 tracking-wider">
        {formatDuration(elapsedMs)}
      </div>

      <div class="flex flex-wrap gap-2 justify-center">
        {/* 开始 */}
        <button
          onClick={onStart}
          disabled={!isIdle}
          class="ctrl-btn bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"
        >
          <svg
            class="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10" />
            <circle cx="12" cy="12" r="4" fill="currentColor" />
          </svg>
          开始
        </button>

        {/* 暂停 */}
        {isRecording && (
          <button
            onClick={onPause}
            class="ctrl-btn bg-amber-500 hover:bg-amber-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <rect x="6" y="4" width="4" height="16" />
              <rect x="14" y="4" width="4" height="16" />
            </svg>
            暂停
          </button>
        )}

        {/* 继续 */}
        {isPaused && (
          <button
            onClick={onResume}
            class="ctrl-btn bg-primary-600 hover:bg-primary-700 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="12" cy="12" r="10" />
              <polygon points="10 8 16 12 10 16 10 8" fill="currentColor" />
            </svg>
            继续
          </button>
        )}

        {/* 停止 */}
        <button
          onClick={onStop}
          disabled={isIdle}
          class="ctrl-btn bg-red-500 hover:bg-red-600 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"
        >
          <svg
            class="w-4 h-4"
            viewBox="0 0 24 24"
            fill="none"
            stroke="currentColor"
            stroke-width="2"
          >
            <circle cx="12" cy="12" r="10" />
            <rect x="8" y="8" width="8" height="8" fill="currentColor" />
          </svg>
          停止
        </button>

        {/* 取消 */}
        {showCancel && (
          <button
            onClick={onCancel}
            disabled={isIdle}
            class="ctrl-btn bg-gray-400 hover:bg-gray-500 text-white px-4 py-2 rounded-lg text-sm font-medium flex items-center gap-1.5 transition-colors"
          >
            <svg
              class="w-4 h-4"
              viewBox="0 0 24 24"
              fill="none"
              stroke="currentColor"
              stroke-width="2"
            >
              <circle cx="12" cy="12" r="10" />
              <line x1="8" y1="8" x2="16" y2="16" />
              <line x1="16" y1="8" x2="8" y2="16" />
            </svg>
            取消
          </button>
        )}
      </div>
    </div>
  );
}

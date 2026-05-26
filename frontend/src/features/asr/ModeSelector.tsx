import type { RecognitionMode } from '../../types';

interface ModeSelectorProps {
  mode: RecognitionMode;
  onModeChange: (mode: RecognitionMode) => void;
  disabled?: boolean;
}

export function ModeSelector({ mode, onModeChange, disabled }: ModeSelectorProps) {
  return (
    <div class="bg-gray-50 rounded-xl p-4 border border-gray-100">
      <label class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">
        识别模式
      </label>
      <div class="flex gap-2">
        <button
          onClick={() => onModeChange('realtime')}
          disabled={disabled}
          class={`mode-select-btn flex-1 py-2 px-3 rounded-lg text-xs font-medium border-2 transition-all text-center ${
            mode === 'realtime' ? 'active' : ''
          }`}
        >
          <div class="font-semibold">实时识别</div>
          <div class="text-gray-400 mt-0.5">边说边识别</div>
        </button>
        <button
          onClick={() => onModeChange('fileTranscription')}
          disabled={disabled}
          class={`mode-select-btn flex-1 py-2 px-3 rounded-lg text-xs font-medium border-2 transition-all text-center ${
            mode === 'fileTranscription' ? 'active' : ''
          }`}
        >
          <div class="font-semibold">录音后识别</div>
          <div class="text-gray-400 mt-0.5">录完再识别</div>
        </button>
      </div>
    </div>
  );
}

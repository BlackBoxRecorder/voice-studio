import { MODEL_DESCRIPTIONS } from '../../config';
import type { RecognitionMode } from '../../types';

const REALTIME_MODELS = [
  { value: 'qwen3-asr-flash-realtime', label: 'qwen3-asr-flash-realtime (推荐)', group: 'Qwen ASR' },
  { value: 'fun-asr-realtime', label: 'fun-asr-realtime', group: 'Fun-ASR' },
];

const FILE_MODELS = [
  { value: 'qwen3-asr-flash-filetrans', label: 'qwen3-asr-flash-filetrans (推荐)', group: '千问录音文件识别' },
  { value: 'fun-asr', label: 'fun-asr', group: 'Fun-ASR 录音文件识别' },
  { value: 'paraformer-v2', label: 'paraformer-v2', group: 'Paraformer 录音文件识别' },
];

interface ModelSelectorProps {
  mode: RecognitionMode;
  model: string;
  onModelChange: (model: string) => void;
  disabled?: boolean;
}

export function ModelSelector({ mode, model, onModelChange, disabled }: ModelSelectorProps) {
  const models = mode === 'realtime' ? REALTIME_MODELS : FILE_MODELS;
  const description = MODEL_DESCRIPTIONS[model] || '实时语音识别模型';

  return (
    <div class="bg-white rounded-xl p-4 border border-gray-200 shadow-sm">
      <label class="text-xs font-semibold text-gray-500 uppercase tracking-wider mb-2 block">
        选择模型
      </label>
      <select
        value={model}
        onChange={(e) => onModelChange((e.target as HTMLSelectElement).value)}
        disabled={disabled}
        class="w-full border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:border-primary-500 focus:ring-1 focus:ring-primary-500 outline-none"
      >
        {Object.entries(
          models.reduce<Record<string, typeof models>>((groups, m) => {
            if (!groups[m.group]) groups[m.group] = [];
            groups[m.group].push(m);
            return groups;
          }, {}),
        ).map(([group, items]) => (
          <optgroup key={group} label={group}>
            {items.map((item) => (
              <option key={item.value} value={item.value}>
                {item.label}
              </option>
            ))}
          </optgroup>
        ))}
      </select>
      <div class="text-xs text-gray-400 mt-2">{description}</div>
    </div>
  );
}

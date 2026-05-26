import { BASIC_VOICES } from '../../config';
import type { CustomVoice } from '../../types';

interface VoiceSelectorProps {
  mode: 'basic' | 'custom';
  onModeChange: (mode: 'basic' | 'custom') => void;
  selectedVoice: string;
  onSelectVoice: (voice: string) => void;
  customVoices: CustomVoice[];
}

export function VoiceSelector({
  mode,
  onModeChange,
  selectedVoice,
  onSelectVoice,
  customVoices,
}: VoiceSelectorProps) {
  return (
    <div class="bg-gray-50 rounded-xl p-5 border border-gray-100 space-y-4">
      <h3 class="text-sm font-semibold text-gray-700">音色选择</h3>
      <div class="flex flex-col sm:flex-row sm:items-center gap-4">
        <div class="flex items-center gap-4">
          <span class="text-sm font-medium text-gray-600">使用模式:</span>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="ttsMode"
              value="basic"
              checked={mode === 'basic'}
              onChange={() => onModeChange('basic')}
              class="text-primary-500 focus:ring-primary-500"
            />
            <span class="text-sm">预设音色</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="ttsMode"
              value="custom"
              checked={mode === 'custom'}
              onChange={() => onModeChange('custom')}
              class="text-primary-500 focus:ring-primary-500"
            />
            <span class="text-sm">自定义音色</span>
          </label>
        </div>
        <div class="flex items-center gap-2">
          <span class="text-sm font-medium text-gray-600">选择音色:</span>
          <select
            value={selectedVoice}
            onChange={(e) => onSelectVoice((e.target as HTMLSelectElement).value)}
            class="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:border-primary-500 outline-none min-w-[240px]"
          >
            {mode === 'basic'
              ? BASIC_VOICES.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))
              : customVoices.map((v) => (
                  <option key={v.voice_id} value={v.voice_id}>
                    {v.prefix} ({v.voice_id})
                  </option>
                ))}
            {mode === 'custom' && customVoices.length === 0 && (
              <option value="" disabled>
                暂无自定义音色，请先克隆
              </option>
            )}
          </select>
        </div>
      </div>
    </div>
  );
}

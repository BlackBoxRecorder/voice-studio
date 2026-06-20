import { useEffect, useRef, useState } from "preact/hooks";
import { BASIC_VOICES } from "../../config";
import type { CustomVoice } from "../../types";

interface VoiceSelectorProps {
  mode: "basic" | "custom";
  onModeChange: (mode: "basic" | "custom") => void;
  selectedVoice: string;
  onSelectVoice: (voice: string) => void;
  customVoices: CustomVoice[];
  language: "zh" | "en";
  onLanguageChange: (lang: "zh" | "en") => void;
}

export function VoiceSelector({
  mode,
  onModeChange,
  selectedVoice,
  onSelectVoice,
  customVoices,
  language,
  onLanguageChange,
}: VoiceSelectorProps) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [isPlaying, setIsPlaying] = useState(false);

  // 语言或模式切换时，自动选第一个可用音色
  useEffect(() => {
    if (mode === "basic") {
      const voices = BASIC_VOICES.filter((v) => v.language === language);
      if (voices.length > 0) {
        onSelectVoice(voices[0].id);
      }
    } else if (customVoices.length > 0) {
      onSelectVoice(customVoices[0].voice_id);
    }
  }, [language, mode]);

  const handlePreview = () => {
    if (audioRef.current) {
      audioRef.current.pause();
      audioRef.current = null;
      setIsPlaying(false);
      return;
    }
    const audio = new Audio(`/static/audio/${selectedVoice}.mp3`);
    audio.onended = () => {
      audioRef.current = null;
      setIsPlaying(false);
    };
    audio.onerror = () => {
      audioRef.current = null;
      setIsPlaying(false);
    };
    audio.play().catch(() => {
      audioRef.current = null;
      setIsPlaying(false);
    });
    audioRef.current = audio;
    setIsPlaying(true);
  };

  const filteredVoices =
    mode === "basic" ? BASIC_VOICES.filter((v) => v.language === language) : [];

  return (
    <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm space-y-4">
      <h3 class="text-sm font-semibold text-gray-700">音色选择</h3>
      <div class="flex flex-col sm:flex-row sm:items-center gap-4">
        <div class="flex items-center gap-4">
          <span class="text-sm font-medium text-gray-600">使用模式:</span>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="ttsMode"
              value="basic"
              checked={mode === "basic"}
              onChange={() => onModeChange("basic")}
              class="text-primary-500 focus:ring-primary-500"
            />
            <span class="text-sm">预设音色</span>
          </label>
          <label class="flex items-center gap-1.5 cursor-pointer">
            <input
              type="radio"
              name="ttsMode"
              value="custom"
              checked={mode === "custom"}
              onChange={() => onModeChange("custom")}
              class="text-primary-500 focus:ring-primary-500"
            />
            <span class="text-sm">自定义音色</span>
          </label>
        </div>

        {mode === "basic" && (
          <div class="flex items-center gap-3">
            <span class="text-sm font-medium text-gray-600">语言:</span>
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="ttsLanguage"
                value="zh"
                checked={language === "zh"}
                onChange={() => onLanguageChange("zh")}
                class="text-primary-500 focus:ring-primary-500"
              />
              <span class="text-sm">中文</span>
            </label>
            <label class="flex items-center gap-1.5 cursor-pointer">
              <input
                type="radio"
                name="ttsLanguage"
                value="en"
                checked={language === "en"}
                onChange={() => onLanguageChange("en")}
                class="text-primary-500 focus:ring-primary-500"
              />
              <span class="text-sm">English</span>
            </label>
          </div>
        )}

        <div class="flex items-center gap-2">
          <span class="text-sm font-medium text-gray-600">选择音色:</span>
          <select
            value={selectedVoice}
            onChange={(e) =>
              onSelectVoice((e.target as HTMLSelectElement).value)
            }
            class="border border-gray-200 rounded-lg px-3 py-2 text-sm bg-white focus:border-primary-500 outline-none min-w-[240px]"
          >
            {mode === "basic"
              ? filteredVoices.map((v) => (
                  <option key={v.id} value={v.id}>
                    {v.name}
                  </option>
                ))
              : customVoices.map((v) => (
                  <option key={v.voice_id} value={v.voice_id}>
                    {v.prefix} ({v.voice_id})
                  </option>
                ))}
            {mode === "basic" && filteredVoices.length === 0 && (
              <option value="" disabled>
                暂无可用音色
              </option>
            )}
            {mode === "custom" && customVoices.length === 0 && (
              <option value="" disabled>
                暂无自定义音色，请先克隆
              </option>
            )}
          </select>

          <button
            onClick={handlePreview}
            class="flex items-center justify-center w-8 h-8 rounded-lg border border-gray-200 hover:bg-gray-50 text-gray-500 hover:text-primary-600 transition-colors"
            title={isPlaying ? "停止试听" : "试听"}
          >
            {isPlaying ? (
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <rect x="6" y="4" width="4" height="16" rx="1" />
                <rect x="14" y="4" width="4" height="16" rx="1" />
              </svg>
            ) : (
              <svg class="w-4 h-4" fill="currentColor" viewBox="0 0 24 24">
                <path d="M8 5v14l11-7z" />
              </svg>
            )}
          </button>
        </div>
      </div>
    </div>
  );
}

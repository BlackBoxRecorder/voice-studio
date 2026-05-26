import { useState, useRef, useCallback } from 'preact/hooks';
import { useAppContext } from '../../context/AppContext';
import type { CustomVoice } from '../../types';
import { deleteVoice } from '../../services/voice-enroll';

interface VoiceListProps {
  voices: CustomVoice[];
  onRefresh: () => void;
}

export function VoiceList({ voices, onRefresh }: VoiceListProps) {
  const { toast } = useAppContext();
  const [playingId, setPlayingId] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement | null>(null);

  const handlePreview = useCallback(
    (voice: CustomVoice) => {
      if (!voice.resource_link) return;

      if (!audioRef.current) {
        audioRef.current = new Audio();
        audioRef.current.onended = () => setPlayingId(null);
      }

      if (playingId === voice.voice_id && !audioRef.current.paused) {
        audioRef.current.pause();
        setPlayingId(null);
        return;
      }

      if (playingId && audioRef.current) {
        audioRef.current.pause();
      }

      audioRef.current.src = voice.resource_link;
      audioRef.current.play().then(() => {
        setPlayingId(voice.voice_id);
      }).catch((err) => console.error('播放失败:', err));
    },
    [playingId],
  );

  const handleDelete = async (voiceId: string) => {
    if (!confirm('确定删除该音色吗？')) return;
    try {
      await deleteVoice(voiceId);
      toast.show('已删除');
      onRefresh();
    } catch (e) {
      toast.show('删除失败: ' + (e instanceof Error ? e.message : String(e)));
    }
  };

  return (
    <div class="bg-gray-50 rounded-xl p-5 border border-gray-100 space-y-4">
      <div class="flex items-center justify-between">
        <h3 class="text-sm font-semibold text-gray-700">已有音色</h3>
        <button
          onClick={onRefresh}
          class="text-xs text-primary-600 hover:text-primary-700 font-medium transition-colors"
        >
          刷新列表
        </button>
      </div>
      <div class="space-y-2 max-h-72 overflow-y-auto">
        {voices.length === 0 && (
          <div class="text-gray-400 text-sm">暂无自定义音色</div>
        )}
        {voices.map((v) => (
          <div
            key={v.voice_id}
            class="flex items-center justify-between p-3 bg-white rounded-lg hover:bg-gray-50 transition-colors border border-gray-100"
          >
            <div class="flex flex-col">
              <span class="text-sm font-medium text-gray-700">{v.prefix}</span>
              <span class="text-[10px] text-gray-400 font-mono">
                {v.voice_id}
              </span>
            </div>
            <div class="flex items-center space-x-3">
              {v.resource_link && (
                <button
                  onClick={() => handlePreview(v)}
                  class={`text-xs flex items-center font-medium ${
                    playingId === v.voice_id
                      ? 'text-red-500 hover:text-red-700'
                      : 'text-primary-600 hover:text-primary-700'
                  }`}
                >
                  {playingId === v.voice_id ? (
                    <>
                      <svg
                        class="w-3.5 h-3.5 mr-1"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fill-rule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 8h4v4H8V8z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      停止
                    </>
                  ) : (
                    <>
                      <svg
                        class="w-3.5 h-3.5 mr-1"
                        fill="currentColor"
                        viewBox="0 0 20 20"
                      >
                        <path
                          fill-rule="evenodd"
                          d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z"
                          clip-rule="evenodd"
                        />
                      </svg>
                      试听
                    </>
                  )}
                </button>
              )}
              <button
                onClick={() => handleDelete(v.voice_id)}
                class="text-red-500 hover:text-red-700 text-xs font-medium"
              >
                删除
              </button>
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

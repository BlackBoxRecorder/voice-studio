import { useState, useRef } from 'preact/hooks';
import { useAppContext } from '../../context/AppContext';
import { synthesizeBasic, synthesizeCustom } from '../../services/tts';
import { VoiceSelector } from './VoiceSelector';
import { TextInput } from './TextInput';

export function TtsPage() {
  const { toast, customVoices } = useAppContext();

  const [voiceMode, setVoiceMode] = useState<'basic' | 'custom'>('basic');
  const [selectedVoice, setSelectedVoice] = useState('longanyang');
  const [text, setText] = useState('');
  const [isProcessing, setIsProcessing] = useState(false);
  const [audioSrc, setAudioSrc] = useState<string | null>(null);
  const audioRef = useRef<HTMLAudioElement>(null);

  const handleSynthesize = async () => {
    if (!text) {
      toast.show('请输入文本');
      return;
    }
    if (!selectedVoice) {
      toast.show('请先选择或创建一个音色');
      return;
    }

    setIsProcessing(true);
    try {
      const result =
        voiceMode === 'basic'
          ? await synthesizeBasic(text, selectedVoice)
          : await synthesizeCustom(text, selectedVoice);

      if (result.output_file) {
        setAudioSrc(result.output_file);
        toast.show('合成成功');
        // Auto-play after state update
        setTimeout(() => audioRef.current?.play(), 100);
      } else {
        toast.show('合成失败：未返回音频文件');
      }
    } catch (e) {
      toast.show('合成异常: ' + (e instanceof Error ? e.message : String(e)));
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div class="flex-grow space-y-4">
      <VoiceSelector
        mode={voiceMode}
        onModeChange={setVoiceMode}
        selectedVoice={selectedVoice}
        onSelectVoice={setSelectedVoice}
        customVoices={customVoices}
      />
      <TextInput value={text} onChange={setText} />

      {/* 操作区 */}
      <div class="bg-white rounded-xl p-5 border border-gray-200 shadow-sm flex items-center gap-4">
        <button
          onClick={handleSynthesize}
          disabled={isProcessing}
          class="bg-primary-600 hover:bg-primary-700 text-white px-8 py-2.5 rounded-lg text-sm font-medium transition-colors disabled:opacity-40 disabled:cursor-not-allowed"
        >
          {isProcessing ? '合成中...' : '合成语音'}
        </button>
        {audioSrc && (
          <div class="flex-grow">
            <audio ref={audioRef} src={audioSrc} controls class="w-full h-10" />
          </div>
        )}
      </div>
    </div>
  );
}

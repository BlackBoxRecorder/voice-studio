import { useState, useCallback } from "preact/hooks";
import type { TabId, CustomVoice } from "./types";
import { AppContext } from "./context/AppContext";
import { WebSocketProvider } from "./context/WebSocketContext";
import { useToast } from "./hooks/useToast";
import { listVoices, getVoiceDetail } from "./services/voice-enroll";
import { TabBar } from "./components/TabBar";
import { Toast } from "./components/Toast";
import { AsrPage } from "./features/asr/AsrPage";
import { TtsPage } from "./features/tts/TtsPage";
import { VoiceClonePage } from "./features/voice-clone/VoiceClonePage";
import { SubtitlePage } from "./features/subtitle/SubtitlePage";

const TABS = [
  { id: "asr", label: "语音转文字" },
  { id: "tts", label: "文字转语音" },
  { id: "clone", label: "声音克隆" },
  { id: "subtitle", label: "音频转字幕" },
];

export function App() {
  const toast = useToast();
  const [activeTab, setActiveTab] = useState<TabId>("asr");
  const [customVoices, setCustomVoices] = useState<CustomVoice[]>([]);

  const refreshCustomVoices = useCallback(async () => {
    try {
      const voiceIds = await listVoices();
      const voices: CustomVoice[] = await Promise.all(
        voiceIds.map(async (voiceId) => {
          try {
            const detail = await getVoiceDetail(voiceId);
            const parts = voiceId.split("-");
            const parsedPrefix =
              parts.length >= 2 ? parts[parts.length - 2] : "未知";
            return {
              voice_id: voiceId,
              prefix: parsedPrefix,
              resource_link: detail.voice_details?.resource_link || "",
            };
          } catch {
            return {
              voice_id: voiceId,
              prefix: "获取失败",
              resource_link: "",
            };
          }
        }),
      );
      setCustomVoices(voices);
    } catch (e) {
      console.error("加载音色列表失败", e);
    }
  }, []);

  return (
    <AppContext.Provider
      value={{
        toast,
        customVoices,
        refreshCustomVoices,
        activeTab,
        setActiveTab,
      }}
    >
      <WebSocketProvider>
        <Toast message={toast.message} isVisible={toast.isVisible} />
        <TabBar
          activeTab={activeTab}
          tabs={TABS}
          onTabChange={(id) => setActiveTab(id as TabId)}
        />
        <main class="flex-grow flex flex-col mt-4">
          {activeTab === "asr" && <AsrPage />}
          {activeTab === "tts" && <TtsPage />}
          {activeTab === "clone" && <VoiceClonePage />}
          {activeTab === "subtitle" && <SubtitlePage />}
        </main>
      </WebSocketProvider>
    </AppContext.Provider>
  );
}

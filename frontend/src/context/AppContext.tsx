import { createContext } from 'preact';
import { useContext } from 'preact/hooks';
import type { TabId, CustomVoice } from '../types';
import type { useToast } from '../hooks/useToast';

export interface AppContextValue {
  toast: ReturnType<typeof useToast>;
  customVoices: CustomVoice[];
  refreshCustomVoices: () => Promise<void>;
  activeTab: TabId;
  setActiveTab: (tab: TabId) => void;
}

export const AppContext = createContext<AppContextValue | null>(null);

export function useAppContext(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) {
    throw new Error('useAppContext must be used within AppContext.Provider');
  }
  return ctx;
}

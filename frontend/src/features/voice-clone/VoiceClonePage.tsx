import { useEffect, useCallback } from 'preact/hooks';
import { useAppContext } from '../../context/AppContext';
import { EnrollForm } from './EnrollForm';
import { VoiceList } from './VoiceList';

export function VoiceClonePage() {
  const { customVoices, refreshCustomVoices } = useAppContext();

  // Auto-refresh on mount
  useEffect(() => {
    refreshCustomVoices();
  }, [refreshCustomVoices]);

  const handleEnrollComplete = useCallback(() => {
    refreshCustomVoices();
  }, [refreshCustomVoices]);

  return (
    <div class="flex-grow space-y-5">
      <EnrollForm onEnrollComplete={handleEnrollComplete} />
      <VoiceList voices={customVoices} onRefresh={refreshCustomVoices} />
    </div>
  );
}

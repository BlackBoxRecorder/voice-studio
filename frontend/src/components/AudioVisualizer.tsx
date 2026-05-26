import { useAudioVisualizer } from '../hooks/useAudioVisualizer';

interface AudioVisualizerProps {
  analyser: AnalyserNode | null;
  active: boolean;
}

export function AudioVisualizer({ analyser, active }: AudioVisualizerProps) {
  const { canvasRef } = useAudioVisualizer({ analyser, active });

  return (
    <div class="visualizer-container rounded-lg overflow-hidden bg-white border border-gray-200">
      <canvas ref={canvasRef} width={600} height={60} />
    </div>
  );
}

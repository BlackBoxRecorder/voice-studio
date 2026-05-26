interface SubtitleBlock {
  index: string;
  time: string;
  text: string;
}

interface SubtitlePreviewProps {
  srtContent: string;
  onDownload: () => void;
}

function parseSrt(srtText: string): SubtitleBlock[] {
  const lines = srtText.trim().split('\n');
  const blocks: SubtitleBlock[] = [];
  let current: Partial<SubtitleBlock> = {};

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === '') {
      if (current.index && current.time && current.text) {
        blocks.push(current as SubtitleBlock);
      }
      current = {};
    } else if (!current.index) {
      current.index = line;
    } else if (!current.time) {
      current.time = line;
    } else {
      current.text = current.text ? current.text + '\n' + line : line;
    }
  }

  if (current.index && current.time && current.text) {
    blocks.push(current as SubtitleBlock);
  }

  return blocks;
}

export function SubtitlePreview({ srtContent, onDownload }: SubtitlePreviewProps) {
  const blocks = parseSrt(srtContent);

  return (
    <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div class="flex items-center gap-2">
          <h3 class="text-sm font-semibold text-gray-700">字幕预览</h3>
          <span class="text-xs text-gray-400">共 {blocks.length} 条字幕</span>
        </div>
        <button
          onClick={onDownload}
          class="bg-primary-600 hover:bg-primary-700 text-white px-4 py-1.5 rounded-lg text-xs font-medium transition-colors flex items-center gap-1.5"
        >
          <svg
            class="w-3.5 h-3.5"
            fill="none"
            stroke="currentColor"
            viewBox="0 0 24 24"
          >
            <path
              stroke-linecap="round"
              stroke-linejoin="round"
              stroke-width="2"
              d="M4 16v1a3 3 0 003 3h10a3 3 0 003-3v-1m-4-4l-4 4m0 0l-4-4m4 4V4"
            />
          </svg>
          下载 SRT
        </button>
      </div>
      <div class="max-h-96 overflow-y-auto p-4 text-sm text-gray-700 leading-relaxed space-y-3">
        {blocks.map((block) => (
          <div
            key={block.index}
            class="mb-4 p-3 bg-gray-50 rounded border border-gray-200"
          >
            <div class="text-blue-600 font-bold text-sm mb-1">
              {block.index}
            </div>
            <div class="text-gray-500 text-xs mb-2 font-mono">{block.time}</div>
            <div class="text-gray-800 text-sm leading-relaxed whitespace-pre-line">
              {block.text}
            </div>
          </div>
        ))}
      </div>
    </div>
  );
}

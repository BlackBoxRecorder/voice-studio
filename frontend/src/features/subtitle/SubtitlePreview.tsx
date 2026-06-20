interface SubtitleBlock {
  index: string;
  time: string;
  text: string;
}

interface SubtitlePreviewProps {
  srtContent: string;
  plainText?: string | null;
  activeTab: "text" | "srt";
  onTabChange: (tab: "text" | "srt") => void;
  onDownload: () => void;
}

function parseSrt(srtText: string): SubtitleBlock[] {
  const lines = srtText.trim().split("\n");
  const blocks: SubtitleBlock[] = [];
  let current: Partial<SubtitleBlock> = {};

  for (const rawLine of lines) {
    const line = rawLine.trim();
    if (line === "") {
      if (current.index && current.time && current.text) {
        blocks.push(current as SubtitleBlock);
      }
      current = {};
    } else if (!current.index) {
      current.index = line;
    } else if (!current.time) {
      current.time = line;
    } else {
      current.text = current.text ? current.text + "\n" + line : line;
    }
  }

  if (current.index && current.time && current.text) {
    blocks.push(current as SubtitleBlock);
  }

  return blocks;
}

export function SubtitlePreview({
  srtContent,
  plainText,
  activeTab,
  onTabChange,
  onDownload,
}: SubtitlePreviewProps) {
  const blocks = parseSrt(srtContent);

  const handleCopyText = async () => {
    if (!plainText) return;
    try {
      await navigator.clipboard.writeText(plainText);
    } catch {
      const textarea = document.createElement("textarea");
      textarea.value = plainText;
      textarea.style.position = "fixed";
      textarea.style.opacity = "0";
      document.body.appendChild(textarea);
      textarea.select();
      document.execCommand("copy");
      document.body.removeChild(textarea);
    }
  };

  return (
    <div class="bg-white rounded-xl border border-gray-200 shadow-sm overflow-hidden">
      {/* Tab 切换 + 操作按钮 */}
      <div class="flex items-center justify-between px-4 py-3 border-b border-gray-100">
        <div class="flex items-center gap-1 bg-gray-100 rounded-lg p-0.5">
          <button
            onClick={() => onTabChange("text")}
            class={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              activeTab === "text"
                ? "bg-white text-gray-800 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            纯文本
          </button>
          <button
            onClick={() => onTabChange("srt")}
            class={`px-3 py-1 rounded-md text-xs font-medium transition-colors ${
              activeTab === "srt"
                ? "bg-white text-gray-800 shadow-sm"
                : "text-gray-500 hover:text-gray-700"
            }`}
          >
            SRT 字幕
          </button>
        </div>
        <div class="flex items-center gap-2">
          {activeTab === "srt" && (
            <>
              <span class="text-xs text-gray-400">
                共 {blocks.length} 条字幕
              </span>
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
            </>
          )}
        </div>
      </div>

      {/* 内容区 */}
      {activeTab === "text" ? (
        <div class="max-h-[480px] overflow-y-auto p-4">
          {plainText ? (
            <div class="space-y-3">
              <div class="flex justify-end">
                <button
                  onClick={handleCopyText}
                  class="text-xs text-gray-500 hover:text-primary-600 flex items-center gap-1 transition-colors"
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
                      d="M8 16H6a2 2 0 01-2-2V6a2 2 0 012-2h8a2 2 0 012 2v2m-6 12h8a2 2 0 002-2v-8a2 2 0 00-2-2h-8a2 2 0 00-2 2v8a2 2 0 002 2z"
                    />
                  </svg>
                  一键复制
                </button>
              </div>
              <div class="text-sm text-gray-700 leading-relaxed whitespace-pre-line">
                {plainText}
              </div>
            </div>
          ) : (
            <div class="flex flex-col items-center justify-center py-16 text-gray-400">
              <svg
                class="w-10 h-10 mb-3"
                fill="none"
                stroke="currentColor"
                viewBox="0 0 24 24"
              >
                <path
                  stroke-linecap="round"
                  stroke-linejoin="round"
                  stroke-width="1.5"
                  d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z"
                />
              </svg>
              <span class="text-sm">暂无文本内容</span>
            </div>
          )}
        </div>
      ) : (
        <div class="max-h-[480px] overflow-y-auto p-4 text-sm text-gray-700 leading-relaxed space-y-3">
          {blocks.map((block) => (
            <div
              key={block.index}
              class="p-3 bg-gray-50 rounded-lg border border-gray-100"
            >
              <div class="flex items-center gap-3 mb-1.5">
                <span class="inline-flex items-center justify-center w-6 h-6 rounded-full bg-primary-100 text-primary-600 text-xs font-bold">
                  {block.index}
                </span>
                <span class="text-gray-400 text-xs font-mono">
                  {block.time}
                </span>
              </div>
              <div class="text-gray-700 text-sm leading-relaxed whitespace-pre-line pl-9">
                {block.text}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

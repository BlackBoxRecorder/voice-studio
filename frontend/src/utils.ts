/** 工具函数 */

export function escapeHtml(text: string): string {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

export function formatFileSize(bytes: number): string {
  if (bytes === 0) return "0 Bytes";
  const k = 1024;
  const sizes = ["Bytes", "KB", "MB", "GB"];
  const i = Math.floor(Math.log(bytes) / Math.log(k));
  return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + " " + sizes[i];
}

export function formatDuration(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function formatTime(ms: number): string {
  const totalSeconds = Math.floor(ms / 1000);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return `${String(hours).padStart(2, "0")}:${String(minutes).padStart(2, "0")}:${String(seconds).padStart(2, "0")}`;
}

export function floatToInt16(floatArray: Float32Array): Int16Array {
  const int16Array = new Int16Array(floatArray.length);
  for (let i = 0; i < floatArray.length; i++) {
    const s = Math.max(-1, Math.min(1, floatArray[i]));
    int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7fff;
  }
  return int16Array;
}

export function int16ToBase64(int16Array: Int16Array): string {
  const bytes = new Uint8Array(int16Array.buffer);
  let binary = "";
  for (let i = 0; i < bytes.byteLength; i++) {
    binary += String.fromCharCode(bytes[i]);
  }
  return btoa(binary);
}

export function similarity(str1: string, str2: string): number {
  const longer = str1.length > str2.length ? str1 : str2;
  const shorter = str1.length > str2.length ? str2 : str1;
  if (longer.length === 0) return 1.0;
  const distance = levenshteinDistance(longer, shorter);
  return (longer.length - distance) / longer.length;
}

function levenshteinDistance(str1: string, str2: string): number {
  const matrix: number[][] = [];
  for (let i = 0; i <= str2.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= str1.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= str2.length; i++) {
    for (let j = 1; j <= str1.length; j++) {
      if (str2[i - 1] === str1[j - 1]) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1,
        );
      }
    }
  }
  return matrix[str2.length][str1.length];
}

export function normalizePunctuation(text: string): string {
  // 去除末尾不可见的 Unicode 格式字符（零宽空格、零宽连接符、BOM 等）
  // 这些字符不会被 trim() 清除，但会干扰末尾标点检测
  /*
  text = text.replace(/[\u200b-\u200f\u2028-\u202f\u2060-\u206f\ufeff]+$/, "");

  if (text.endsWith("\u{ff0c}")) {
    text = text.slice(0, -1) + "\u{3002}";
  }
  if (text.endsWith(",")) {
    text = text.slice(0, -1) + "\u{3002}";
  }
  const lastChar = text[text.length - 1];
  const hasEndingPunctuation = /[\u{3002}\u{ff01}\u{ff1f}.!?]/u.test(lastChar);
  if (!hasEndingPunctuation && text.length > 0) {
    text += "\u{3002}";
  }
  */
  return text;
}

export function isSimilarText(text1: string, text2: string): boolean {
  if (!text1 || !text2) return false;
  if (text1 === text2) return true;
  const minLen = Math.min(text1.length, text2.length);
  if (minLen >= 4) {
    const longer = text1.length > text2.length ? text1 : text2;
    const shorter = text1.length > text2.length ? text2 : text1;
    if (longer.includes(shorter)) return true;
  }
  return false;
}

/** 为文件上传区域设置拖拽事件处理，返回清理函数 */
export function setupDragAndDrop(
  dropZone: HTMLElement,
  fileInput: HTMLInputElement,
  onFileSelected: (file: File) => void,
  activeClass = "border-primary-400",
): () => void {
  const handleClick = () => fileInput.click();

  const handleDragOver = (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.add(activeClass);
  };

  const handleDragLeave = () => {
    dropZone.classList.remove(activeClass);
  };

  const handleDrop = (e: DragEvent) => {
    e.preventDefault();
    dropZone.classList.remove(activeClass);
    if (e.dataTransfer?.files.length) {
      onFileSelected(e.dataTransfer.files[0]);
    }
  };

  const handleInputChange = (e: Event) => {
    const target = e.target as HTMLInputElement;
    if (target.files?.length) {
      onFileSelected(target.files[0]);
    }
  };

  dropZone.addEventListener("click", handleClick);
  dropZone.addEventListener("dragover", handleDragOver);
  dropZone.addEventListener("dragleave", handleDragLeave);
  dropZone.addEventListener("drop", handleDrop);
  fileInput.addEventListener("change", handleInputChange);

  return () => {
    dropZone.removeEventListener("click", handleClick);
    dropZone.removeEventListener("dragover", handleDragOver);
    dropZone.removeEventListener("dragleave", handleDragLeave);
    dropZone.removeEventListener("drop", handleDrop);
    fileInput.removeEventListener("change", handleInputChange);
  };
}

/** 合并转录文本（去重叠叠拼接） */
export function mergeTranscriptText(data: { text: string }[]): string {
  if (data.length === 0) return "";
  if (data.length === 1) return data[0].text;

  let result = data[0].text;

  for (let i = 1; i < data.length; i++) {
    const currentText = data[i].text;
    let overlapLength = 0;
    for (
      let len = Math.min(result.length, currentText.length);
      len >= 5;
      len--
    ) {
      const resultEnd = result.slice(-len);
      const currentStart = currentText.slice(0, len);
      if (resultEnd === currentStart) {
        overlapLength = len;
        break;
      }
    }

    if (overlapLength === 0) {
      result += " " + currentText;
    } else {
      result += currentText.slice(overlapLength);
    }
  }

  return result;
}

// CJK 汉字 Unicode 范围（与后端 app/utils.py 一致）
const CJK_RE =
  /[\u4e00-\u9fff\u3400-\u4dbf\uf900-\ufaff\u2e80-\u2eff\u3000-\u303f\u31c0-\u31ef\u2f00-\u2fdf\u2ff0-\u2fff\ua000-\ua48f\ua490-\ua4cf\uac00-\ud7af]/;

/** 加权字符计数：CJK 汉字 = 2，其他 = 1 */
export function weightedCharCount(text: string): number {
  let count = 0;
  for (const ch of text) {
    count += CJK_RE.test(ch) ? 2 : 1;
  }
  return count;
}

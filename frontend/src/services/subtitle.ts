/** 字幕生成服务 — Fun-ASR 异步转写 */

import { API_ENDPOINTS } from "../config";
import { apiPostForm } from "./api";
import type { SubtitleAlignResult } from "../types";

export async function alignSubtitle(
  audioFile: File,
  textLines?: string[],
  diarization?: boolean,
  mergeSpeaker?: boolean,
  speakerFirst?: string,
  speakerSecond?: string,
): Promise<SubtitleAlignResult> {
  const formData = new FormData();
  formData.append("audio", audioFile, audioFile.name);
  if (textLines && textLines.length > 0) {
    formData.append("text_lines", textLines.join("\n"));
  }
  if (diarization) {
    formData.append("diarization", "true");
  }
  if (mergeSpeaker) {
    formData.append("merge_speaker", "true");
  }
  if (speakerFirst) {
    formData.append("speaker_first", speakerFirst);
  }
  if (speakerSecond) {
    formData.append("speaker_second", speakerSecond);
  }
  return apiPostForm<SubtitleAlignResult>(
    API_ENDPOINTS.SUBTITLE_ALIGN,
    formData,
  );
}

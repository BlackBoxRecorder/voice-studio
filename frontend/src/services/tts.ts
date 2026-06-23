/** TTS 服务 */

import { API_ENDPOINTS } from "../config";
import { apiPost, apiPostForm, apiGet } from "./api";
import type { TtsSynthesisResult, SrtTaskResultData } from "../types";

// ---- SRT 任务轮询结果类型 ----
export interface SrtTaskStatusResult {
  status: string;
  progress?: { done: number; total: number };
  result?: SrtTaskResultData;
  error?: string;
}

export async function synthesizeBasic(
  text: string,
  voice: string,
  rate: number = 1.0,
): Promise<TtsSynthesisResult> {
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_BASIC, {
    text,
    voice,
    rate,
  });
}

export async function synthesizeCustom(
  text: string,
  voiceId: string,
  instruction?: string,
): Promise<TtsSynthesisResult> {
  const body: Record<string, unknown> = { text, voice_id: voiceId };
  if (instruction) body.instruction = instruction;
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_CUSTOM, body);
}

export async function submitSrtTask(
  srtFile: File,
  voiceId: string,
  voiceType: "basic" | "custom" = "basic",
  rate: number = 1.0,
): Promise<{ task_id: string }> {
  const formData = new FormData();
  formData.append("srt_file", srtFile, srtFile.name);
  formData.append("voice_id", voiceId);
  formData.append("voice_type", voiceType);
  formData.append("rate", String(rate));
  return apiPostForm<{ task_id: string }>(
    API_ENDPOINTS.TTS_SRT_SYNTHESIS_SUBMIT,
    formData,
  );
}

export async function querySrtTaskStatus(
  taskId: string,
): Promise<SrtTaskStatusResult> {
  return apiGet<SrtTaskStatusResult>(
    API_ENDPOINTS.TTS_SRT_SYNTHESIS_STATUS(taskId),
  );
}

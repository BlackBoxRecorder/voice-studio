/** ASR 服务 */

import { API_ENDPOINTS, POLL_INTERVAL, MAX_POLL_COUNT } from "../config";
import { apiPostForm, apiGet } from "./api";
import type { PollingResult } from "../types";

export async function submitTranscription(audioBlob: Blob): Promise<string> {
  const formData = new FormData();
  formData.append("audio", audioBlob, "recording.webm");
  const result = await apiPostForm<{ taskId: string }>(
    API_ENDPOINTS.TRANSCRIPTION_SUBMIT,
    formData,
  );
  return result.taskId;
}

export async function queryTranscription(
  taskId: string,
): Promise<{ status: string; data?: PollingResult }> {
  const raw = await apiGet<PollingResult>(
    `${API_ENDPOINTS.TRANSCRIPTION_QUERY}/${taskId}`,
  );
  return { status: raw.status, data: raw };
}

export { POLL_INTERVAL, MAX_POLL_COUNT };

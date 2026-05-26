/** ASR 服务 */

import { API_ENDPOINTS, POLL_INTERVAL, MAX_POLL_COUNT } from '../config';
import { apiPostForm, apiGet } from './api';
import type { PollingResult } from '../types';

export async function submitTranscription(
  audioBlob: Blob,
  model: string,
): Promise<string> {
  const formData = new FormData();
  formData.append('audio', audioBlob, 'recording.webm');
  formData.append('model', model);
  const result = await apiPostForm<{ taskId: string }>(
    API_ENDPOINTS.TRANSCRIPTION_SUBMIT,
    formData,
  );
  return result.taskId;
}

export async function queryTranscription(
  taskId: string,
  model: string,
): Promise<PollingResult> {
  return apiGet<PollingResult>(
    `${API_ENDPOINTS.TRANSCRIPTION_QUERY}/${taskId}?model=${model}`,
  );
}

export { POLL_INTERVAL, MAX_POLL_COUNT };

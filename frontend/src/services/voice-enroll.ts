/** 声音注册服务 */

import { API_ENDPOINTS } from "../config";
import { apiGet, apiPost, apiDelete } from "./api";
import type { VoiceEnrollResult } from "../types";

interface VoiceListResponse {
  voices: Array<string | { voice_id?: string; id?: string }>;
}

export async function listVoices(): Promise<string[]> {
  const data = await apiGet<VoiceListResponse>(API_ENDPOINTS.VOICE_ENROLL);
  return (data.voices || []).map((v) =>
    typeof v === "string" ? v : v.voice_id || v.id || "",
  );
}

export interface VoiceDetail {
  voice_details?: {
    resource_link?: string;
  };
}

export async function getVoiceDetail(voiceId: string): Promise<VoiceDetail> {
  return apiGet<VoiceDetail>(`${API_ENDPOINTS.VOICE_ENROLL}${voiceId}`);
}

export async function enrollVoice(
  audioUrl: string,
  prefix: string,
  targetModel: string,
): Promise<VoiceEnrollResult> {
  return apiPost<VoiceEnrollResult>(API_ENDPOINTS.VOICE_ENROLL, {
    audio_url: audioUrl,
    prefix,
    target_model: targetModel,
  });
}

export async function getVoiceStatus(
  voiceId: string,
): Promise<{ status: string; raw_status?: string }> {
  return apiGet<{ status: string; raw_status?: string }>(
    `${API_ENDPOINTS.VOICE_ENROLL}${voiceId}/status`,
  );
}

export async function deleteVoice(voiceId: string): Promise<void> {
  await apiDelete(`${API_ENDPOINTS.VOICE_ENROLL}${voiceId}`);
}

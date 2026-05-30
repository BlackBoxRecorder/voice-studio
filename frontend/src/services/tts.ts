/** TTS 服务 */

import { API_ENDPOINTS } from '../config';
import { apiPost, apiPostForm } from './api';
import type { TtsSynthesisResult, SrtSynthesisResult } from '../types';

export async function synthesizeBasic(
  text: string,
  voice: string,
): Promise<TtsSynthesisResult> {
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_BASIC, {
    text,
    voice,
  });
}

export async function synthesizeCustom(
  text: string,
  voiceId: string,
): Promise<TtsSynthesisResult> {
  return apiPost<TtsSynthesisResult>(API_ENDPOINTS.TTS_CUSTOM, {
    text,
    voice_id: voiceId,
  });
}

export async function synthesizeFromSrt(
  srtFile: File,
  voiceId: string,
  voiceType: 'basic' | 'custom' = 'basic',
): Promise<SrtSynthesisResult> {
  const formData = new FormData();
  formData.append('srt_file', srtFile, srtFile.name);
  formData.append('voice_id', voiceId);
  formData.append('voice_type', voiceType);
  return apiPostForm<SrtSynthesisResult>(
    API_ENDPOINTS.TTS_SRT_SYNTHESIS,
    formData,
  );
}

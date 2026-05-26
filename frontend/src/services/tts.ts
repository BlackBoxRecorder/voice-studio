/** TTS 服务 */

import { API_ENDPOINTS } from '../config';
import { apiPost } from './api';
import type { TtsSynthesisResult } from '../types';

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

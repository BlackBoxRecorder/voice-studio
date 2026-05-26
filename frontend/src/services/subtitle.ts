/** 字幕对齐服务 */

import { API_ENDPOINTS } from '../config';
import { apiPostForm } from './api';
import type { SubtitleAlignResult } from '../types';

export async function alignSubtitle(
  audioFile: File,
  textLines: string[],
): Promise<SubtitleAlignResult> {
  const formData = new FormData();
  formData.append('audio', audioFile, audioFile.name);
  formData.append('text_lines', textLines.join('\n'));
  return apiPostForm<SubtitleAlignResult>(
    API_ENDPOINTS.SUBTITLE_ALIGN,
    formData,
  );
}

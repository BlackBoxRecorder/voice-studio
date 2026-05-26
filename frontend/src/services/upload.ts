/** 文件上传服务 */

import { API_ENDPOINTS } from '../config';
import { apiPostForm } from './api';
import type { UploadResult } from '../types';

export async function uploadFile(file: File): Promise<string> {
  const formData = new FormData();
  formData.append('file', file);
  const result = await apiPostForm<UploadResult>(
    API_ENDPOINTS.UPLOAD,
    formData,
  );
  if (result.status !== 'success' || !result.url) {
    throw new Error(result.detail || '上传失败');
  }
  return result.url;
}

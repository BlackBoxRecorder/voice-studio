/** 所有类型定义 */

// Tab 标识
export type TabId = "asr" | "tts" | "clone" | "subtitle";

// 识别模式
export type RecognitionMode = "realtime" | "fileTranscription";

// 录音状态
export type RecorderStatus = "idle" | "recording" | "paused" | "stopped";

// 转录显示模式
export type DisplayMode = "timestamp" | "paragraph";

// 转录条目
export interface TranscriptEntry {
  timestamp: string;
  text: string;
}

// 预设音色
export interface BasicVoice {
  id: string;
  name: string;
  language: "zh" | "en";
}

// 自定义音色
export interface CustomVoice {
  voice_id: string;
  prefix: string;
  resource_link: string;
}

// WebSocket 消息类型
export interface WsMessage {
  type: string;
  text?: string;
  transcript?: string;
  message?: string;
  data?: WsAsrData;
}

export interface WsAsrData {
  type: string;
  text?: string;
  transcript?: string;
  error?: { message: string };
}

// 转录结果相关类型
export interface TranscriptionResult {
  transcripts?: TranscriptionTranscript[];
  sentences?: TranscriptionSentence[];
  results?: TranscriptionSentence[];
  output?: TranscriptionOutput;
  text?: string;
}

export interface TranscriptionTranscript {
  sentences?: TranscriptionSentence[];
  text?: string;
  begin_time?: number;
}

export interface TranscriptionSentence {
  text?: string;
  content?: string;
  begin_time?: number;
  start_time?: number;
}

export interface TranscriptionOutput {
  text?: string;
  sentences?: TranscriptionSentence[];
}

// 文件转录轮询结果
export interface PollingResult {
  status: string;
  transcription?: TranscriptionResult;
  fetchError?: string;
  rawOutput?: unknown;
}

// TTS 合成结果
export interface TtsSynthesisResult {
  audio_url: string;
  audio_id: string;
  expires_at: number;
}

// 声音注册结果
export interface VoiceEnrollResult {
  voice_id: string;
  detail?: string;
}

// 字幕对齐结果
export interface SubtitleAlignResult {
  success: boolean;
  srt_content?: string;
  plain_text?: string;
  warnings?: number[];
  error?: string;
}

// 上传结果
export interface UploadResult {
  status: string;
  url?: string;
  detail?: string;
}

// SRT 合成结果（同步模式响应）
export interface SrtSynthesisResult {
  success: boolean;
  output_file?: string;
  total_duration_ms?: number;
  segments_count?: number;
  detail?: string;
  error?: string;
}

// SRT 后台任务轮询结果数据（不含 success 字段，由外层 status 表示）
export interface SrtTaskResultData {
  output_file?: string;
  total_duration_ms?: number;
  segments_count?: number;
}

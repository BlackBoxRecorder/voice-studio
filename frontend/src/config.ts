/** 常量配置 */

import type { BasicVoice } from "./types";

// 轮询配置
export const POLL_INTERVAL = 2000; // ms
export const MAX_POLL_COUNT = 300;

// 文件上传
export const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

// WebSocket
export const WS_RECONNECT_DELAY = 3000; // ms

// API 端点
export const API_ENDPOINTS = {
  TRANSCRIPTION_SUBMIT: "/api/transcription/submit",
  TRANSCRIPTION_QUERY: "/api/transcription/query",
  SUBTITLE_ALIGN: "/api/subtitle/align",
  UPLOAD: "/api/upload/",
  TTS_BASIC: "/api/tts/basic-synthesis/",
  TTS_CUSTOM: "/api/tts/custom-voice-synthesis/",
  TTS_SRT_SYNTHESIS: "/api/tts/srt-synthesis/",
  VOICE_ENROLL: "/api/voice-enroll/",
} as const;

// ASR 默认模型
export const ASR_DEFAULT_REALTIME_MODEL = "fun-asr-realtime";
export const ASR_DEFAULT_FILE_MODEL = "fun-asr";

// 模型描述
export const MODEL_DESCRIPTIONS: Record<string, string> = {
  "fun-asr-realtime":
    "Fun-ASR 稳定版，支持中文普通话、方言及英文识别，16kHz采样率",
  "fun-asr": "Fun-ASR 稳定版，支持歌唱识别，适合会议/直播场景，最长12小时",
};

// 转录数据最大条目数
export const MAX_TRANSCRIPT_ENTRIES = 10000;

// 预设音色列表 - 按语言分组

export const ZH_VOICES: BasicVoice[] = [
  { id: "longanyang", name: "龙安洋 (阳光大男孩)", language: "zh" },
  { id: "longanhuan", name: "龙安欢 (欢脱元气女)", language: "zh" },
];

export const EN_VOICES: BasicVoice[] = [
  { id: "loongabby", name: "loongabby (美式英文女)", language: "en" },
  { id: "loongandy", name: "loongandy (美式英文男)", language: "en" },
  { id: "loongannie", name: "loongannie (美式英文女)", language: "en" },
  { id: "loongava", name: "loongava (美式英文女)", language: "en" },
  { id: "loongbeth", name: "loongbeth (美式英文女)", language: "en" },
];

export const BASIC_VOICES: BasicVoice[] = [...ZH_VOICES, ...EN_VOICES];

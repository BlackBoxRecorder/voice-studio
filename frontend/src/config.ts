/** 常量配置 */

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

// 预设音色列表
export const BASIC_VOICES = [
  { id: "longanyang", name: "龙安洋 (男声)" },
  { id: "longanhuan", name: "龙安欢 (女声)" },
  { id: "longhuhu_v3", name: "龙呼呼 (童声)" },
  { id: "longfei_v3", name: "龙飞 (男声)" },
  { id: "longanwen_v3", name: "龙安温 (女声)" },
  { id: "longyingmu_v3", name: "龙应沐 (男声)" },
  { id: "longxing_v3", name: "龙星 (男声)" },
  { id: "longhao_v3", name: "龙浩 (男声)" },
  { id: "longanya_v3", name: "龙安雅 (女声)" },
  { id: "longsanshu_v3", name: "龙三叔 (男声)" },
  { id: "longyuan_v3", name: "龙媛 (女声)" },
  { id: "longyue_v3", name: "龙悦 (女声)" },
  { id: "longnan_v3", name: "龙楠 (男声)" },
  { id: "longlaoyi_v3", name: "龙老姨 (女声)" },
  { id: "longhouge_v3", name: "龙猴哥 (男声)" },
  { id: "longanran_v3", name: "龙安燃 (男声)" },
] as const;

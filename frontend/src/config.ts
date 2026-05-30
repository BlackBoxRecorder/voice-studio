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
  TRANSCRIPTION_SUBMIT: '/api/transcription/submit',
  TRANSCRIPTION_QUERY: '/api/transcription/query',
  SUBTITLE_ALIGN: '/api/subtitle/align',
  UPLOAD: '/api/upload/',
  TTS_BASIC: '/api/tts/basic-synthesis/',
  TTS_CUSTOM: '/api/tts/custom-voice-synthesis/',
  TTS_SRT_SYNTHESIS: '/api/tts/srt-synthesis/',
  VOICE_ENROLL: '/api/voice-enroll/',
} as const;

// 模型描述
export const MODEL_DESCRIPTIONS: Record<string, string> = {
  'qwen3-asr-flash-realtime':
    '千问3 ASR Flash 实时语音识别，支持多语种高精度识别和情感识别，16kHz采样率',
  'fun-asr-realtime':
    'Fun-ASR 稳定版，支持中文普通话、方言及英文识别，16kHz采样率',
  'qwen3-asr-flash-filetrans':
    '千问3-ASR-Flash-Filetrans，支持最长12小时录音，情感识别，字级别时间戳',
  'fun-asr':
    'Fun-ASR 稳定版，支持歌唱识别，适合会议/直播场景，最长12小时',
  'paraformer-v2':
    'Paraformer V2，支持多语种及多种方言，最长12小时',
};

// 转录数据最大条目数
export const MAX_TRANSCRIPT_ENTRIES = 10000;

// 预设音色列表
export const BASIC_VOICES = [
  { id: 'longanyang', name: '龙安洋 (男声)' },
  { id: 'longanhuan', name: '龙安欢 (女声)' },
  { id: 'longhuhu_v3', name: '龙呼呼 (童声)' },
  { id: 'longfei_v3', name: '龙飞 (男声)' },
  { id: 'longanwen_v3', name: '龙安温 (女声)' },
  { id: 'longyingmu_v3', name: '龙应沐 (男声)' },
  { id: 'longxing_v3', name: '龙星 (男声)' },
  { id: 'longhao_v3', name: '龙浩 (男声)' },
  { id: 'longanya_v3', name: '龙安雅 (女声)' },
  { id: 'longsanshu_v3', name: '龙三叔 (男声)' },
  { id: 'longyuan_v3', name: '龙媛 (女声)' },
  { id: 'longyue_v3', name: '龙悦 (女声)' },
  { id: 'longnan_v3', name: '龙楠 (男声)' },
  { id: 'longlaoyi_v3', name: '龙老姨 (女声)' },
  { id: 'longhouge_v3', name: '龙猴哥 (男声)' },
  { id: 'longanran_v3', name: '龙安燃 (男声)' },
] as const;

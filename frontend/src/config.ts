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
  TTS_SRT_SYNTHESIS_SUBMIT: "/api/tts/srt-synthesis/submit",
  TTS_SRT_SYNTHESIS_STATUS: (taskId: string) =>
    `/api/tts/srt-synthesis/${taskId}/status`,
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
  { id: "longhuhu_v3", name: "龙呼呼 (天真烂漫女童)", language: "zh" },
  { id: "longpaopao_v3", name: "龙泡泡 (飞天泡泡音)", language: "zh" },
  { id: "longfei_v3", name: "龙飞 (热血磁性男)", language: "zh" },
  { id: "longyingxiao_v3", name: "龙应笑 (清甜推销女)", language: "zh" },
  { id: "longyingxun_v3", name: "龙应询 (年轻青涩男)", language: "zh" },
  { id: "longyingjing_v3", name: "龙应静 (低调冷静女)", language: "zh" },
  { id: "longyingling_v3", name: "龙应聆 (温和共情女)", language: "zh" },
  { id: "longyingtao_v3", name: "龙应桃 (温柔淡定女)", language: "zh" },
  { id: "longxiaochun_v3", name: "龙小淳 (知性积极女)", language: "zh" },
  { id: "longxiaoxia_v3", name: "龙小夏 (沉稳权威女)", language: "zh" },
  { id: "longyumi_v3", name: "YUMI (正经青年女)", language: "zh" },
  { id: "longanyun_v3", name: "龙安昀 (居家暖男)", language: "zh" },
  { id: "longanwen_v3", name: "龙安温 (优雅知性女)", language: "zh" },
  { id: "longanli_v3", name: "龙安莉 (利落从容女)", language: "zh" },
  { id: "longanlang_v3", name: "龙安朗 (清爽利落男)", language: "zh" },
  { id: "longyingmu_v3", name: "龙应沐 (优雅知性女)", language: "zh" },
  { id: "longantai_v3", name: "龙安台 (嗲甜台湾女)", language: "zh" },
  { id: "longhua_v3", name: "龙华 (元气甜美女)", language: "zh" },
  { id: "longcheng_v3", name: "龙橙 (智慧青年男)", language: "zh" },
  { id: "longmiao_v3", name: "龙妙 (抑扬顿挫女)", language: "zh" },
  { id: "longsanshu_v3", name: "龙三叔 (沉稳质感男)", language: "zh" },
  { id: "longyuan_v3", name: "龙媛 (温暖治愈女)", language: "zh" },
  { id: "longyue_v3", name: "龙悦 (温暖磁性女)", language: "zh" },
  { id: "longxiu_v3", name: "龙修 (博才说书男)", language: "zh" },
  { id: "longnan_v3", name: "龙楠 (睿智青年男)", language: "zh" },
  { id: "longwanjun_v3", name: "龙婉君 (细腻柔声女)", language: "zh" },
  { id: "longyichen_v3", name: "龙逸尘 (洒脱活力男)", language: "zh" },
  { id: "longlaobo_v3", name: "龙老伯 (沧桑岁月爷)", language: "zh" },
  { id: "longlaoyi_v3", name: "龙老姨 (烟火从容阿姨)", language: "zh" },
  { id: "longjiqi_v3", name: "龙机器 (呆萌机器人)", language: "zh" },
  { id: "longhouge_v3", name: "龙猴哥 (经典猴哥)", language: "zh" },
  { id: "longdaiyu_v3", name: "龙黛玉 (娇率才女音)", language: "zh" },
  { id: "longanran_v3", name: "龙安燃 (活泼质感女)", language: "zh" },
  { id: "longanxuan_v3", name: "龙安宣 (经典直播女)", language: "zh" },
  { id: "longshuo_v3", name: "龙硕 (博才干练男)", language: "zh" },
  { id: "longshu_v3", name: "龙书 (沉稳青年男)", language: "zh" },
  { id: "loongbella_v3", name: "Bella3.0 (精准干练女)", language: "zh" },
];

export const EN_VOICES: BasicVoice[] = [
  { id: "loongabby_v3", name: "loongabby (美式英文女)", language: "en" },
  { id: "loongandy_v3", name: "loongandy (美式英文男)", language: "en" },
  { id: "loongannie_v3", name: "loongannie (美式英文女)", language: "en" },
  { id: "loongava_v3", name: "loongava (美式英文女)", language: "en" },
  { id: "loongbeth_v3", name: "loongbeth (美式英文女)", language: "en" },
  { id: "loongbetty_v3", name: "loongbetty (美式英文女)", language: "en" },
  { id: "loongcally_v3", name: "loongcally (美式英文女)", language: "en" },
  { id: "loongcindy_v3", name: "loongcindy (美式英文女)", language: "en" },
  { id: "loongdavid_v3", name: "loongdavid (美式英文男)", language: "en" },
  { id: "loongeric_v3", name: "loongeric (英式英文男)", language: "en" },
  { id: "loongluna_v3", name: "loongluna (英式英文女)", language: "en" },
];

export const BASIC_VOICES: BasicVoice[] = [...ZH_VOICES, ...EN_VOICES];

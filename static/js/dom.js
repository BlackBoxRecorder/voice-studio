/**
 * DOM 元素引用模块
 */

// ASR 控制按钮
export const startBtn = document.getElementById('startBtn');
export const pauseBtn = document.getElementById('pauseBtn');
export const resumeBtn = document.getElementById('resumeBtn');
export const stopBtn = document.getElementById('stopBtn');
export const cancelBtn = document.getElementById('cancelBtn');
export const copyBtn = document.getElementById('copyBtn');
export const clearBtn = document.getElementById('clearBtn');

// 显示模式切换
export const modeTimestampBtn = document.getElementById('modeTimestamp');
export const modeParagraphBtn = document.getElementById('modeParagraph');

// 状态显示
export const timerDisplay = document.getElementById('timer');
export const statusIndicator = document.getElementById('statusIndicator');
export const statusText = document.getElementById('statusText');

// 转录显示
export const transcript = document.getElementById('transcript');
export const interimText = document.getElementById('interimText');

// 统计
export const charCount = document.getElementById('charCount');
export const wordCount = document.getElementById('wordCount');

// 可视化
export const canvas = document.getElementById('audioVisualizer');
export const canvasCtx = canvas.getContext('2d');

// 提示消息
export const toast = document.getElementById('toast');

// 转录容器
export const transcriptContainer = document.querySelector('.transcript-container');

// 模式选择
export const modeRealtimeBtn = document.getElementById('modeRealtime');
export const modeFileTransBtn = document.getElementById('modeFileTrans');

// 模型选择
export const modelSelectRealtime = document.getElementById('modelSelectRealtime');
export const modelSelectFile = document.getElementById('modelSelectFile');
export const modelDescription = document.getElementById('modelDescription');

/**
 * 状态管理模块
 */

// WebSocket 连接
export let ws = null;

// 音频相关
export let audioContext = null;
export let mediaStream = null;
export let mediaRecorder = null;
export let audioWorkletNode = null;

// 录音计时
export let recordingStartTime = null;
export let recordingElapsedTime = 0;
export let timerInterval = null;

// 录音状态
export let isRecording = false;
export let isPaused = false;
export let audioBuffer = [];

// 当前模型
export let currentModel = 'qwen3-asr-flash-realtime';

// 识别模式
export let recognitionMode = 'realtime';

// 录音文件相关
export let recordedBlob = null;
export let transcriptionTaskId = null;
export let transcriptionPollInterval = null;

// 转录数据存储
export let transcriptData = [];
export let displayMode = 'timestamp';

// 可视化
export let visualizationInterval = null;

// Setter 函数
export function setWs(value) { ws = value; }
export function setAudioContext(value) { audioContext = value; }
export function setMediaStream(value) { mediaStream = value; }
export function setMediaRecorder(value) { mediaRecorder = value; }
export function setAudioWorkletNode(value) { audioWorkletNode = value; }
export function setRecordingStartTime(value) { recordingStartTime = value; }
export function setRecordingElapsedTime(value) { recordingElapsedTime = value; }
export function setTimerInterval(value) { timerInterval = value; }
export function setIsRecording(value) { isRecording = value; }
export function setIsPaused(value) { isPaused = value; }
export function setAudioBuffer(value) { audioBuffer = value; }
export function setCurrentModel(value) { currentModel = value; }
export function setRecognitionMode(value) { recognitionMode = value; }
export function setRecordedBlob(value) { recordedBlob = value; }
export function setTranscriptionTaskId(value) { transcriptionTaskId = value; }
export function setTranscriptionPollInterval(value) { transcriptionPollInterval = value; }
export function setTranscriptData(value) { transcriptData = value; }
export function setDisplayMode(value) { displayMode = value; }
export function setVisualizationInterval(value) { visualizationInterval = value; }

// 音频处理器引用
export const audioProcessors = {
    processor: null,
    source: null
};

export function setAudioProcessor(processor) {
    audioProcessors.processor = processor;
}

export function setAudioSource(source) {
    audioProcessors.source = source;
}

/**
 * 应用入口文件
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { MODEL_DESCRIPTIONS } from './config.js';
import { connectWebSocket } from './websocket.js';
import { startRecording, pauseRecording, resumeRecording, stopRecording, cancelRecording } from './audio.js';
import { switchDisplayMode, copyTranscript, clearTranscript } from './transcript.js';
import { showToast, resizeCanvas, updateModelDescription, getModelDisplayName } from './ui.js';
import { initTabs } from './tabs.js';
import { initTTS } from './tts.js';
import { initVoiceClone } from './voice-clone.js';
import { initSubtitle } from './subtitle.js';

function init() {
    // ASR 功能初始化
    setupEventListeners();
    resizeCanvas();
    window.addEventListener('resize', resizeCanvas);
    connectWebSocket();
    initModeSelector();
    initModelSelector();

    // Tab 切换
    initTabs();

    // TTS 初始化
    initTTS();

    // 声音克隆初始化
    initVoiceClone();

    // 字幕生成初始化
    initSubtitle();
}

function setupEventListeners() {
    dom.startBtn.addEventListener('click', startRecording);
    dom.pauseBtn.addEventListener('click', pauseRecording);
    dom.resumeBtn.addEventListener('click', resumeRecording);
    dom.stopBtn.addEventListener('click', stopRecording);
    dom.cancelBtn.addEventListener('click', cancelRecording);

    dom.copyBtn.addEventListener('click', copyTranscript);
    dom.clearBtn.addEventListener('click', clearTranscript);

    dom.modeTimestampBtn.addEventListener('click', () => switchDisplayMode('timestamp'));
    dom.modeParagraphBtn.addEventListener('click', () => switchDisplayMode('paragraph'));
}

function initModeSelector() {
    dom.modeRealtimeBtn.addEventListener('click', () => {
        switchRecognitionMode('realtime');
    });

    dom.modeFileTransBtn.addEventListener('click', () => {
        switchRecognitionMode('fileTranscription');
    });
}

function switchRecognitionMode(mode) {
    // 清理当前模式的资源
    if (state.isRecording) {
        stopRecording();
    }
    // 清理轮询定时器
    if (state.transcriptionPollInterval) {
        clearInterval(state.transcriptionPollInterval);
        state.setTranscriptionPollInterval(null);
    }
    
    state.setRecognitionMode(mode);

    if (mode === 'realtime') {
        dom.modeRealtimeBtn.classList.add('active');
        dom.modeFileTransBtn.classList.remove('active');
        dom.modelSelectRealtime.classList.remove('hidden');
        dom.modelSelectFile.classList.add('hidden');
        state.setCurrentModel(dom.modelSelectRealtime.value);
    } else {
        dom.modeRealtimeBtn.classList.remove('active');
        dom.modeFileTransBtn.classList.add('active');
        dom.modelSelectRealtime.classList.add('hidden');
        dom.modelSelectFile.classList.remove('hidden');
        state.setCurrentModel(dom.modelSelectFile.value);
    }

    updateModelDescription();
    showToast(mode === 'realtime' ? '已切换到实时识别模式' : '已切换到录音后识别模式');
}

function initModelSelector() {
    dom.modelSelectRealtime.addEventListener('change', (e) => {
        state.setCurrentModel(e.target.value);
        updateModelDescription();
        showToast(`已切换到: ${getModelDisplayName()}`);
    });

    dom.modelSelectFile.addEventListener('change', (e) => {
        state.setCurrentModel(e.target.value);
        updateModelDescription();
        showToast(`已切换到: ${getModelDisplayName()}`);
    });
}

document.addEventListener('DOMContentLoaded', init);

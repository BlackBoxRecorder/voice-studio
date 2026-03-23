/**
 * UI 更新模块
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { MODEL_DESCRIPTIONS } from './config.js';
import { formatTime } from './utils.js';
import { mergeTranscriptText } from './transcript.js';

export function showToast(message) {
    dom.toast.textContent = message;
    dom.toast.classList.add('show');
    setTimeout(() => {
        dom.toast.classList.remove('show');
    }, 3000);
}

export function updateUIState(stateName) {
    const isRealtime = state.recognitionMode === 'realtime';

    switch (stateName) {
        case 'recording':
            dom.startBtn.disabled = true;
            dom.pauseBtn.disabled = false;
            dom.pauseBtn.classList.remove('hidden');
            dom.resumeBtn.disabled = true;
            dom.resumeBtn.classList.add('hidden');
            dom.stopBtn.disabled = false;
            dom.cancelBtn.disabled = isRealtime;
            dom.cancelBtn.classList.toggle('hidden', isRealtime);
            dom.modelSelectRealtime.disabled = true;
            dom.modelSelectFile.disabled = true;
            dom.modeRealtimeBtn.disabled = true;
            dom.modeFileTransBtn.disabled = true;
            dom.statusIndicator.className = 'status-indicator recording';
            dom.statusText.textContent = '正在录音...';
            break;

        case 'paused':
            dom.startBtn.disabled = true;
            dom.pauseBtn.disabled = true;
            dom.pauseBtn.classList.add('hidden');
            dom.resumeBtn.disabled = false;
            dom.resumeBtn.classList.remove('hidden');
            dom.stopBtn.disabled = false;
            dom.cancelBtn.disabled = isRealtime;
            dom.cancelBtn.classList.toggle('hidden', isRealtime);
            dom.modelSelectRealtime.disabled = true;
            dom.modelSelectFile.disabled = true;
            dom.modeRealtimeBtn.disabled = true;
            dom.modeFileTransBtn.disabled = true;
            dom.statusIndicator.className = 'status-indicator paused';
            dom.statusText.textContent = '已暂停';
            break;

        case 'stopped':
            dom.startBtn.disabled = false;
            dom.pauseBtn.disabled = true;
            dom.pauseBtn.classList.remove('hidden');
            dom.resumeBtn.disabled = true;
            dom.resumeBtn.classList.add('hidden');
            dom.stopBtn.disabled = true;
            dom.cancelBtn.disabled = true;
            dom.cancelBtn.classList.add('hidden');
            dom.modelSelectRealtime.disabled = false;
            dom.modelSelectFile.disabled = false;
            dom.modeRealtimeBtn.disabled = false;
            dom.modeFileTransBtn.disabled = false;
            dom.statusIndicator.className = 'status-indicator';
            break;
    }
}

export function updateModelDescription() {
    const description = MODEL_DESCRIPTIONS[state.currentModel] || '实时语音识别模型';
    dom.modelDescription.textContent = description;
}

export function getModelDisplayName() {
    const select = state.recognitionMode === 'realtime' ? dom.modelSelectRealtime : dom.modelSelectFile;
    const option = select.querySelector(`option[value="${state.currentModel}"]`);
    return option ? option.textContent : state.currentModel;
}

export function resizeCanvas() {
    const container = dom.canvas.parentElement;
    dom.canvas.width = container.clientWidth - 4;
    dom.canvas.height = 60;
}

// 计时器
export function startTimer() {
    state.setTimerInterval(setInterval(() => {
        state.setRecordingElapsedTime(Date.now() - state.recordingStartTime);
        dom.timerDisplay.textContent = formatTime(state.recordingElapsedTime);
    }, 100));
}

export function pauseTimer() {
    clearInterval(state.timerInterval);
}

export function stopTimer() {
    clearInterval(state.timerInterval);
    dom.timerDisplay.textContent = '00:00:00';
}

// 音频可视化
export function initAudioVisualizer(analyser) {
    const bufferLength = analyser.frequencyBinCount;
    const dataArray = new Uint8Array(bufferLength);

    function draw() {
        // 暂停或停止录音时不绘制
        if (!state.isRecording || state.isPaused) return;

        analyser.getByteFrequencyData(dataArray);

        const width = dom.canvas.width;
        const height = dom.canvas.height;

        dom.canvasCtx.fillStyle = '#1f2937';
        dom.canvasCtx.fillRect(0, 0, width, height);

        const barWidth = (width / bufferLength) * 2.5;
        let barHeight;
        let x = 0;

        for (let i = 0; i < bufferLength; i++) {
            barHeight = (dataArray[i] / 255) * height * 0.8;

            const gradient = dom.canvasCtx.createLinearGradient(0, height - barHeight, 0, height);
            gradient.addColorStop(0, '#6366f1');
            gradient.addColorStop(1, '#8b5cf6');

            dom.canvasCtx.fillStyle = gradient;
            dom.canvasCtx.fillRect(x, height - barHeight, barWidth, barHeight);

            x += barWidth + 1;
        }
    }

    // 从 50ms (20fps) 改为 100ms (10fps)，减少资源消耗
    state.setVisualizationInterval(setInterval(draw, 100));
}

export function stopAudioVisualizer() {
    if (state.visualizationInterval) {
        clearInterval(state.visualizationInterval);
        state.setVisualizationInterval(null);
    }
    dom.canvasCtx.fillStyle = '#1f2937';
    dom.canvasCtx.fillRect(0, 0, dom.canvas.width, dom.canvas.height);
}

// 统计
export function updateStats() {
    const text = mergeTranscriptText(state.transcriptData);
    const charCountValue = text.length;
    const wordCountValue = text.trim().split(/\s+/).filter(w => w.length > 0).length;

    dom.charCount.textContent = `${charCountValue} 字符`;
    dom.wordCount.textContent = `${wordCountValue} 词`;
}

export function scrollToBottom() {
    if (dom.transcriptContainer) {
        dom.transcriptContainer.scrollTo({
            top: dom.transcriptContainer.scrollHeight,
            behavior: 'smooth'
        });
    }
}

/**
 * 音频处理模块
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { connectWebSocket } from './websocket.js';
import { showToast, updateUIState, initAudioVisualizer, stopAudioVisualizer, startTimer, pauseTimer, stopTimer } from './ui.js';
import { floatToInt16, int16ToBase64 } from './utils.js';
import { startFileTranscription } from './file-transcription.js';

export async function startRecording() {
    try {
        if (state.recognitionMode === 'realtime') {
            if (!state.ws || state.ws.readyState !== WebSocket.OPEN) {
                showToast('正在连接服务器，请稍候...');
                connectWebSocket();
                return;
            }
        }

        const stream = await navigator.mediaDevices.getUserMedia({
            audio: {
                sampleRate: 16000,
                channelCount: 1,
                echoCancellation: true,
                noiseSuppression: true,
                autoGainControl: true
            }
        });
        state.setMediaStream(stream);

        // 复用已有的 AudioContext，避免资源泄漏
        let ctx = state.audioContext;
        if (!ctx || ctx.state === 'closed') {
            ctx = new (window.AudioContext || window.webkitAudioContext)({
                sampleRate: 16000
            });
            state.setAudioContext(ctx);
        } else if (ctx.state === 'suspended') {
            await ctx.resume();
        }

        const source = ctx.createMediaStreamSource(stream);
        const analyser = ctx.createAnalyser();
        analyser.fftSize = 256;
        source.connect(analyser);
        initAudioVisualizer(analyser);

        if (state.recognitionMode === 'realtime') {
            const processor = ctx.createScriptProcessor(4096, 1, 1);

            processor.onaudioprocess = (e) => {
                if (!state.isRecording || state.isPaused) return;

                const inputData = e.inputBuffer.getChannelData(0);
                const int16Data = floatToInt16(inputData);
                const base64Audio = int16ToBase64(int16Data);

                if (state.ws && state.ws.readyState === WebSocket.OPEN) {
                    state.ws.send(JSON.stringify({
                        type: 'audio',
                        audio: base64Audio
                    }));
                }
            };

            source.connect(processor);
            const gainNode = ctx.createGain();
            gainNode.gain.value = 0;
            processor.connect(gainNode);
            gainNode.connect(ctx.destination);

            state.setAudioProcessor(processor);
            state.setAudioSource(source);

            state.ws.send(JSON.stringify({ type: 'start', model: state.currentModel }));
        } else {
            setupMediaRecorder(stream);
        }

        state.setIsRecording(true);
        state.setIsPaused(false);
        state.setRecordingStartTime(Date.now());
        state.setRecordingElapsedTime(0);
        startTimer();
        updateUIState('recording');
        showToast('开始录音');

    } catch (error) {
        console.error('启动录音失败:', error);
        showToast('无法访问麦克风: ' + error.message);
    }
}

function setupMediaRecorder(stream) {
    const mimeType = MediaRecorder.isTypeSupported('audio/webm') ? 'audio/webm' : 'audio/mp4';

    const recorder = new MediaRecorder(stream, { mimeType });
    state.setMediaRecorder(recorder);

    const chunks = [];

    recorder.ondataavailable = (e) => {
        if (e.data.size > 0) {
            chunks.push(e.data);
        }
    };

    recorder.onstop = () => {
        const blob = new Blob(chunks, { type: mimeType });
        state.setRecordedBlob(blob);
        console.log('[MediaRecorder] 录音完成，文件大小:', blob.size, 'bytes');

        if (state.recognitionMode === 'fileTranscription') {
            startFileTranscription();
        }
    };

    recorder.start(100);
}

export function pauseRecording() {
    state.setIsPaused(true);

    if (state.recognitionMode === 'realtime') {
        if (state.audioProcessors.processor && state.audioProcessors.source) {
            state.audioProcessors.source.disconnect(state.audioProcessors.processor);
        }
    } else {
        if (state.mediaRecorder && state.mediaRecorder.state === 'recording') {
            state.mediaRecorder.pause();
        }
    }

    pauseTimer();
    updateUIState('paused');
    showToast('录音已暂停');
}

export function resumeRecording() {
    state.setIsPaused(false);

    if (state.recognitionMode === 'realtime') {
        if (state.audioProcessors.processor && state.audioProcessors.source) {
            state.audioProcessors.source.connect(state.audioProcessors.processor);
        }
    } else {
        if (state.mediaRecorder && state.mediaRecorder.state === 'paused') {
            state.mediaRecorder.resume();
        }
    }

    state.setRecordingStartTime(Date.now() - state.recordingElapsedTime);
    startTimer();
    updateUIState('recording');
    showToast('继续录音');
}

export function stopRecording() {
    state.setIsRecording(false);
    state.setIsPaused(false);

    if (state.mediaStream) {
        state.mediaStream.getTracks().forEach(track => track.stop());
    }

    // 只断开音频处理器连接，不关闭 AudioContext（便于复用）
    if (state.audioProcessors.source) {
        state.audioProcessors.source.disconnect();
    }
    if (state.audioProcessors.processor) {
        state.audioProcessors.processor.disconnect();
    }

    stopAudioVisualizer();

    if (state.recognitionMode === 'realtime') {
        if (state.ws && state.ws.readyState === WebSocket.OPEN) {
            state.ws.send(JSON.stringify({ type: 'finish' }));
        }
        dom.statusText.textContent = '录音完成';
        showToast('录音已停止');
    } else {
        if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
            state.mediaRecorder.stop();
        }
        dom.statusText.textContent = '录音完成，准备识别...';
        showToast('录音完成，开始转写');
    }

    stopTimer();
    updateUIState('stopped');
}

export function cancelRecording() {
    state.setIsRecording(false);
    state.setIsPaused(false);

    if (state.mediaStream) {
        state.mediaStream.getTracks().forEach(track => track.stop());
    }

    // 只断开音频处理器连接，不关闭 AudioContext（便于复用）
    if (state.audioProcessors.source) {
        state.audioProcessors.source.disconnect();
    }
    if (state.audioProcessors.processor) {
        state.audioProcessors.processor.disconnect();
    }

    stopAudioVisualizer();

    if (state.mediaRecorder && state.mediaRecorder.state !== 'inactive') {
        state.mediaRecorder.onstop = null;
        state.mediaRecorder.stop();
    }

    state.setRecordedBlob(null);
    stopTimer();
    updateUIState('stopped');
    dom.statusText.textContent = '录音已取消';
    showToast('录音已取消');
}

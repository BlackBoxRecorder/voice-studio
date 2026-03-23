/**
 * WebSocket 通信模块
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { showToast, scrollToBottom, updateStats } from './ui.js';
import { appendTranscript } from './transcript.js';

export function closeWebSocket() {
    const ws = state.ws;
    if (ws) {
        ws.onclose = null;  // 移除自动重连的 onclose handler
        ws.onerror = null;
        ws.onmessage = null;
        ws.close();
        state.setWs(null);
    }
}

export function connectWebSocket() {
    closeWebSocket();  // 先关闭旧连接
    
    const protocol = window.location.protocol === 'https:' ? 'wss:' : 'ws:';
    const wsUrl = `${protocol}//${window.location.host}/ws/asr`;

    const ws = new WebSocket(wsUrl);
    state.setWs(ws);

    ws.onopen = () => {
        console.log('[WebSocket] 连接已建立');
        dom.statusText.textContent = '已连接服务器';
    };

    ws.onmessage = (event) => {
        const message = JSON.parse(event.data);
        handleWebSocketMessage(message);
    };

    ws.onclose = () => {
        console.log('[WebSocket] 连接已关闭');
        if (state.isRecording && state.recognitionMode === 'realtime') {
            dom.statusText.textContent = '连接断开，正在重连...';
        } else {
            dom.statusText.textContent = '服务器连接已断开';
        }
        setTimeout(connectWebSocket, 3000);
    };

    ws.onerror = (error) => {
        console.error('[WebSocket] 错误:', error);
        showToast('WebSocket 连接错误');
    };
}

function handleWebSocketMessage(message) {
    console.log('[WebSocket] 收到消息:', message.type);

    if (message.type === 'asr_message' && message.data) {
        handleASRMessage(message.data);
        return;
    }

    switch (message.type) {
        case 'connected':
            dom.statusText.textContent = '已连接到语音识别服务';
            showToast('已连接到语音识别服务');
            break;

        case 'transcription_interim':
            dom.interimText.textContent = message.text;
            scrollToBottom();
            break;

        case 'transcription_final':
            appendTranscript(message.text);
            dom.interimText.textContent = '';
            updateStats();
            break;

        case 'speech_started':
            dom.statusText.textContent = '检测到语音...';
            break;

        case 'speech_stopped':
            dom.statusText.textContent = '语音结束，识别中...';
            break;

        case 'finished':
            dom.statusText.textContent = '识别完成';
            if (message.transcript) {
                appendTranscript(message.transcript);
                updateStats();
            }
            break;

        case 'error':
            dom.statusText.textContent = '识别错误';
            showToast('错误: ' + message.message);
            break;

        case 'disconnected':
            dom.statusText.textContent = '服务连接已断开';
            break;
    }
}

function handleASRMessage(data) {
    const messageType = data.type;

    switch (messageType) {
        case 'session.created':
            dom.statusText.textContent = '已连接到语音识别服务';
            showToast('已连接到语音识别服务');
            break;

        case 'conversation.item.input_audio_transcription.text':
            if (data.text) {
                dom.interimText.textContent = data.text;
                scrollToBottom();
            }
            break;

        case 'conversation.item.input_audio_transcription.completed':
            if (data.transcript) {
                appendTranscript(data.transcript);
                dom.interimText.textContent = '';
                updateStats();
            }
            break;

        case 'input_audio_buffer.speech_started':
            dom.statusText.textContent = '检测到语音...';
            break;

        case 'input_audio_buffer.speech_stopped':
            dom.statusText.textContent = '语音结束，识别中...';
            break;

        case 'session.finished':
            dom.statusText.textContent = '识别完成';
            if (data.transcript) {
                appendTranscript(data.transcript);
                updateStats();
            }
            break;

        case 'error':
            dom.statusText.textContent = '识别错误';
            showToast('错误: ' + (data.error?.message || '识别服务错误'));
            break;
    }
}

/**
 * 转录处理模块
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { MAX_TRANSCRIPT_ENTRIES } from './config.js';
import { escapeHtml, normalizePunctuation, similarity } from './utils.js';
import { scrollToBottom, updateStats } from './ui.js';

export function appendTranscript(text) {
    if (!text || text.trim() === '') return;

    text = normalizePunctuation(text.trim());

    const timestamp = new Date().toLocaleTimeString('zh-CN', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit'
    });

    if (state.transcriptData.length > 0) {
        const lastItem = state.transcriptData[state.transcriptData.length - 1];
        const lastText = lastItem.text;

        if (lastText === text) return;

        for (let i = state.transcriptData.length - 1; i >= Math.max(0, state.transcriptData.length - 5); i--) {
            const historyItem = state.transcriptData[i];
            const historyText = historyItem.text;

            if (text.startsWith(historyText) && text.length > historyText.length) {
                historyItem.text = text;
                historyItem.timestamp = timestamp;
                renderTranscript();
                return;
            }

            if (historyText.startsWith(text) && historyText.length > text.length) {
                return;
            }
        }

        const sim = similarity(lastText, text);
        if (sim > 0.8) {
            if (text.length > lastText.length) {
                lastItem.text = text;
                lastItem.timestamp = timestamp;
                renderTranscript();
                return;
            } else {
                return;
            }
        }
    }

    if (state.transcriptData.length >= MAX_TRANSCRIPT_ENTRIES) {
        state.transcriptData.shift();
    }
    state.transcriptData.push({ timestamp, text });

    renderTranscript();
}

export function renderTranscript() {
    dom.transcript.innerHTML = '';

    if (state.transcriptData.length === 0) {
        dom.copyBtn.disabled = true;
        return;
    }

    if (state.displayMode === 'timestamp') {
        state.transcriptData.forEach(item => {
            const paragraph = document.createElement('div');
            paragraph.className = 'transcript-paragraph';
            paragraph.innerHTML = `<span class="timestamp">[${item.timestamp}]</span> ${escapeHtml(item.text)}`;
            dom.transcript.appendChild(paragraph);
        });
    } else {
        const paragraph = document.createElement('div');
        paragraph.className = 'transcript-paragraph paragraph-mode';
        const fullText = mergeTranscriptText(state.transcriptData);
        paragraph.textContent = fullText;
        dom.transcript.appendChild(paragraph);
    }

    dom.copyBtn.disabled = false;
    scrollToBottom();
}

export function mergeTranscriptText(data) {
    if (data.length === 0) return '';
    if (data.length === 1) return data[0].text;

    let result = data[0].text;

    for (let i = 1; i < data.length; i++) {
        const currentText = data[i].text;
        let overlapLength = 0;
        for (let len = Math.min(result.length, currentText.length); len >= 5; len--) {
            const resultEnd = result.slice(-len);
            const currentStart = currentText.slice(0, len);
            if (resultEnd === currentStart) {
                overlapLength = len;
                break;
            }
        }

        if (overlapLength === 0) {
            result += ' ' + currentText;
        } else {
            result += currentText.slice(overlapLength);
        }
    }

    return result;
}

export function switchDisplayMode(mode) {
    state.setDisplayMode(mode);

    if (mode === 'timestamp') {
        dom.modeTimestampBtn.classList.add('active');
        dom.modeParagraphBtn.classList.remove('active');
    } else {
        dom.modeTimestampBtn.classList.remove('active');
        dom.modeParagraphBtn.classList.add('active');
    }

    renderTranscript();
}

export async function copyTranscript() {
    if (state.transcriptData.length === 0) {
        import('./ui.js').then(({ showToast }) => showToast('没有可复制的内容'));
        return;
    }

    let textToCopy = '';
    if (state.displayMode === 'timestamp') {
        textToCopy = state.transcriptData.map(item => `[${item.timestamp}] ${item.text}`).join('\n');
    } else {
        textToCopy = mergeTranscriptText(state.transcriptData);
    }

    try {
        await navigator.clipboard.writeText(textToCopy);
        import('./ui.js').then(({ showToast }) => showToast('已复制到剪贴板'));
    } catch (error) {
        const textarea = document.createElement('textarea');
        textarea.value = textToCopy;
        textarea.style.position = 'fixed';
        textarea.style.opacity = '0';
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
        import('./ui.js').then(({ showToast }) => showToast('已复制到剪贴板'));
    }
}

export function clearTranscript() {
    if (state.transcriptData.length === 0) return;

    if (confirm('确定要清空所有转录内容吗？')) {
        state.setTranscriptData([]);
        dom.transcript.innerHTML = '';
        dom.interimText.textContent = '';

        if (state.transcriptionPollInterval) {
            clearInterval(state.transcriptionPollInterval);
            state.setTranscriptionPollInterval(null);
        }

        state.setRecordedBlob(null);
        state.setTranscriptionTaskId(null);
        updateStats();
        dom.copyBtn.disabled = true;
        import('./ui.js').then(({ showToast }) => showToast('已清空'));
    }
}

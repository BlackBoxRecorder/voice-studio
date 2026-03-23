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
    const container = dom.transcript;
    if (!container) return;

    const dataCount = state.transcriptData.length;

    // 如果数据被清空，清除所有 DOM
    if (dataCount === 0) {
        container.innerHTML = '';
        dom.copyBtn.disabled = true;
        return;
    }

    if (state.displayMode === 'timestamp') {
        // timestamp 模式：每条数据一个 div
        const existingCount = container.children.length;
        
        // 检查是否从 paragraph 模式切换过来（paragraph 模式只有1个子元素且有 paragraph-mode class）
        const needRebuild = existingCount === 1 && container.firstChild?.classList?.contains('paragraph-mode');
        
        if (needRebuild) {
            container.innerHTML = '';
        }
        
        const currentExistingCount = container.children.length;
        
        // 移除多余的 DOM 节点（数据被删减时）
        while (container.children.length > dataCount) {
            container.removeChild(container.lastChild);
        }

        // 更新已有节点 + 添加新节点
        state.transcriptData.forEach((item, index) => {
            const expectedContent = `<span class="timestamp">[${item.timestamp}]</span> ${escapeHtml(item.text)}`;
            
            if (index < currentExistingCount && !needRebuild) {
                // 更新已有节点的内容（如果变化了）
                const existing = container.children[index];
                if (existing && existing.innerHTML !== expectedContent) {
                    existing.innerHTML = expectedContent;
                }
            } else {
                // 创建新节点
                const paragraph = document.createElement('div');
                paragraph.className = 'transcript-paragraph';
                paragraph.innerHTML = expectedContent;
                container.appendChild(paragraph);
            }
        });
    } else {
        // paragraph 模式：合并所有文本到一个 div
        const fullText = mergeTranscriptText(state.transcriptData);
        
        // 检查是否已有 paragraph-mode 元素
        let paragraph = container.querySelector('.paragraph-mode');
        
        if (!paragraph) {
            // 清空并创建新的 paragraph 元素
            container.innerHTML = '';
            paragraph = document.createElement('div');
            paragraph.className = 'transcript-paragraph paragraph-mode';
            container.appendChild(paragraph);
        }
        
        // 只在内容变化时更新
        if (paragraph.textContent !== fullText) {
            paragraph.textContent = fullText;
        }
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

        // 确保清理所有定时器
        if (state.transcriptionPollInterval) {
            clearInterval(state.transcriptionPollInterval);
            state.setTranscriptionPollInterval(null);
        }
        if (state.timerInterval) {
            clearInterval(state.timerInterval);
            state.setTimerInterval(null);
        }
        if (state.visualizationInterval) {
            clearInterval(state.visualizationInterval);
            state.setVisualizationInterval(null);
        }

        state.setRecordedBlob(null);
        state.setTranscriptionTaskId(null);
        updateStats();
        dom.copyBtn.disabled = true;
        import('./ui.js').then(({ showToast }) => showToast('已清空'));
    }
}

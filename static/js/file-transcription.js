/**
 * 录音文件识别模块
 */

import * as state from './state.js';
import * as dom from './dom.js';
import { showToast, updateStats } from './ui.js';
import { normalizePunctuation, formatDuration } from './utils.js';
import { renderTranscript } from './transcript.js';

export async function startFileTranscription() {
    if (!state.recordedBlob) {
        showToast('没有录音数据');
        return;
    }

    console.log('[FileTranscription] 开始转写，模型:', state.currentModel);

    dom.statusText.textContent = '正在上传音频...';
    dom.statusIndicator.className = 'status-indicator processing';

    try {
        const formData = new FormData();
        formData.append('audio', state.recordedBlob, 'recording.webm');
        formData.append('model', state.currentModel);

        const submitResponse = await fetch('/api/transcription/submit', {
            method: 'POST',
            body: formData
        });

        if (!submitResponse.ok) {
            const error = await submitResponse.json();
            throw new Error(error.detail || error.error || '提交任务失败');
        }

        const submitResult = await submitResponse.json();
        state.setTranscriptionTaskId(submitResult.taskId);

        console.log('[FileTranscription] 任务提交成功:', submitResult.taskId);
        dom.statusText.textContent = '正在识别中...';

        startTranscriptionPolling(submitResult.taskId);

    } catch (error) {
        console.error('[FileTranscription] 转写失败:', error);
        dom.statusText.textContent = '识别失败';
        dom.statusIndicator.className = 'status-indicator error';
        showToast('识别失败: ' + error.message);
    }
}

function startTranscriptionPolling(taskId) {
    let pollCount = 0;
    const maxPolls = 300;

    if (state.transcriptionPollInterval) {
        clearInterval(state.transcriptionPollInterval);
        state.setTranscriptionPollInterval(null);
    }

    const interval = setInterval(async () => {
        pollCount++;

        if (pollCount > maxPolls) {
            clearInterval(interval);
            dom.statusText.textContent = '识别超时';
            dom.statusIndicator.className = 'status-indicator error';
            showToast('任务处理时间过长，请稍后手动查询');
            return;
        }

        try {
            const queryUrl = `/api/transcription/query/${taskId}?model=${state.currentModel}`;
            const response = await fetch(queryUrl);

            if (!response.ok) {
                throw new Error('查询任务状态失败');
            }

            const result = await response.json();
            const status = result.status;

            console.log(`[FileTranscription] 任务状态 [${pollCount}]:`, status);

            if (status === 'SUCCEEDED') {
                clearInterval(interval);
                dom.statusText.textContent = '识别完成';
                dom.statusIndicator.className = 'status-indicator success';

                if (result.fetchError) {
                    console.error('[FileTranscription] 获取转写结果失败:', result.fetchError);
                    dom.statusText.textContent = '识别完成，但获取结果失败';
                    dom.statusIndicator.className = 'status-indicator warning';
                    showToast('识别结果获取失败: ' + result.fetchError);
                }

                if (result.transcription) {
                    handleTranscriptionResult(result.transcription);
                    showToast('录音文件识别完成');
                } else if (!result.fetchError) {
                    console.error('[FileTranscription] 转写结果为空，原始输出:', result.rawOutput);
                    dom.statusText.textContent = '识别完成，但结果为空';
                    dom.statusIndicator.className = 'status-indicator warning';
                    showToast('转写结果为空，请检查控制台');
                }

            } else if (status === 'FAILED' || status === 'UNKNOWN') {
                clearInterval(interval);
                dom.statusText.textContent = '识别失败';
                dom.statusIndicator.className = 'status-indicator error';
                showToast('识别失败');

            } else {
                dom.statusText.textContent = `正在识别中... (${pollCount * 2}s)`;
            }

        } catch (error) {
            console.error('[FileTranscription] 查询失败:', error);
        }
    }, 2000);

    state.setTranscriptionPollInterval(interval);
}

function handleTranscriptionResult(transcription) {
    if (!transcription) {
        showToast('转写结果为空');
        return;
    }

    console.log('[FileTranscription] 转写结果:', transcription);

    state.setTranscriptData([]);

    let parsed = false;

    // 格式 1: transcripts 数组
    if (transcription.transcripts && Array.isArray(transcription.transcripts)) {
        transcription.transcripts.forEach((transcript) => {
            if (transcript.sentences && Array.isArray(transcript.sentences)) {
                transcript.sentences.forEach((sentence) => {
                    const timestamp = formatDuration(sentence.begin_time || 0);
                    const text = sentence.text || '';
                    if (text.trim()) {
                        state.transcriptData.push({
                            timestamp: timestamp,
                            text: normalizePunctuation(text)
                        });
                    }
                });
                parsed = true;
            } else if (transcript.text) {
                const timestamp = formatDuration(transcript.begin_time || 0);
                state.transcriptData.push({
                    timestamp: timestamp,
                    text: normalizePunctuation(transcript.text)
                });
                parsed = true;
            }
        });
    }

    // 格式 2: sentences 数组
    if (!parsed && transcription.sentences && Array.isArray(transcription.sentences)) {
        transcription.sentences.forEach((sentence) => {
            const timestamp = formatDuration(sentence.begin_time || sentence.start_time || 0);
            const text = sentence.text || sentence.content || '';
            if (text.trim()) {
                state.transcriptData.push({
                    timestamp: timestamp,
                    text: normalizePunctuation(text)
                });
            }
        });
        parsed = true;
    }

    // 格式 3: results 数组
    if (!parsed && transcription.results && Array.isArray(transcription.results)) {
        transcription.results.forEach((result) => {
            const text = result.text || result.transcript || result.content || '';
            if (text.trim()) {
                const timestamp = formatDuration(result.begin_time || result.start_time || 0);
                state.transcriptData.push({
                    timestamp: timestamp,
                    text: normalizePunctuation(text)
                });
            }
        });
        parsed = true;
    }

    // 格式 4: output 嵌套
    if (!parsed && transcription.output) {
        const output = transcription.output;
        if (output.text) {
            state.transcriptData.push({ timestamp: '00:00:00', text: normalizePunctuation(output.text) });
            parsed = true;
        } else if (output.sentences && Array.isArray(output.sentences)) {
            output.sentences.forEach((sentence) => {
                const text = sentence.text || sentence.content || '';
                if (text.trim()) {
                    const timestamp = formatDuration(sentence.begin_time || sentence.start_time || 0);
                    state.transcriptData.push({ timestamp, text: normalizePunctuation(text) });
                }
            });
            parsed = true;
        }
    }

    // 格式 5: 简单文本
    if (!parsed && transcription.text && typeof transcription.text === 'string') {
        state.transcriptData.push({ timestamp: '00:00:00', text: normalizePunctuation(transcription.text) });
        parsed = true;
    }

    // 格式 6: 字符串
    if (!parsed && typeof transcription === 'string') {
        state.transcriptData.push({ timestamp: '00:00:00', text: normalizePunctuation(transcription) });
        parsed = true;
    }

    if (!parsed) {
        console.error('[FileTranscription] 无法解析的转写结果格式:', transcription);
        showToast('转写结果格式未知，请查看控制台日志');
        try {
            const rawText = JSON.stringify(transcription, null, 2);
            state.transcriptData.push({ timestamp: '00:00:00', text: '【原始输出】\n' + rawText });
        } catch (e) {
            showToast('无法解析转写结果');
            return;
        }
    }

    renderTranscript();
    updateStats();
}

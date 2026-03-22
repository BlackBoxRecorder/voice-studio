/**
 * 字幕生成前端逻辑模块
 */

import { showToast } from './ui.js';

const ALLOWED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.webm'];
const MAX_FILE_SIZE = 100 * 1024 * 1024; // 100MB

const MODEL_DESCRIPTIONS = {
    'qwen3-asr-flash-filetrans': '支持最长12小时录音，情感识别，字级别时间戳',
    'fun-asr': 'Fun-ASR 稳定版，支持歌唱识别，适合会议/直播场景',
    'paraformer-v2': 'Paraformer V2，支持多语种及多种方言',
};

let selectedFile = null;
let selectedTextFile = null;
let textLines = null;
let subtitleTaskId = null;
let subtitlePollInterval = null;
let subtitleTranscription = null;

export function initSubtitle() {
    const fileInput = document.getElementById('subtitleFileInput');
    const fileZone = document.getElementById('subtitleFileZone');
    const modelSelect = document.getElementById('subtitleModelSelect');
    const submitBtn = document.getElementById('subtitleSubmitBtn');
    const downloadBtn = document.getElementById('subtitleDownloadBtn');

    if (!fileZone || !fileInput) return;

    // 点击上传区触发文件选择
    fileZone.addEventListener('click', () => fileInput.click());

    // 文件选择
    fileInput.addEventListener('change', function () {
        handleFileSelect(this.files[0]);
    });

    // 拖拽上传
    fileZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        fileZone.classList.add('border-primary-400');
    });

    fileZone.addEventListener('dragleave', () => {
        fileZone.classList.remove('border-primary-400');
    });

    fileZone.addEventListener('drop', (e) => {
        e.preventDefault();
        fileZone.classList.remove('border-primary-400');
        const file = e.dataTransfer.files[0];
        if (file) {
            handleFileSelect(file);
            fileInput.files = e.dataTransfer.files;
        }
    });

    // 文案文本文件上传
    const textFileInput = document.getElementById('subtitleTextFileInput');
    const textFileZone = document.getElementById('subtitleTextFileZone');

    if (textFileZone && textFileInput) {
        textFileZone.addEventListener('click', () => textFileInput.click());

        textFileInput.addEventListener('change', function () {
            handleTextFileSelect(this.files[0]);
        });

        textFileZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            textFileZone.classList.add('border-primary-400');
        });

        textFileZone.addEventListener('dragleave', () => {
            textFileZone.classList.remove('border-primary-400');
        });

        textFileZone.addEventListener('drop', (e) => {
            e.preventDefault();
            textFileZone.classList.remove('border-primary-400');
            const file = e.dataTransfer.files[0];
            if (file) {
                handleTextFileSelect(file);
                textFileInput.files = e.dataTransfer.files;
            }
        });
    }

    // 模型选择描述更新
    if (modelSelect) {
        modelSelect.addEventListener('change', () => {
            const desc = document.getElementById('subtitleModelDesc');
            if (desc) {
                desc.textContent = MODEL_DESCRIPTIONS[modelSelect.value] || '';
            }
        });
    }

    // 提交按钮
    if (submitBtn) {
        submitBtn.addEventListener('click', startSubtitleGeneration);
    }

    // 下载按钮
    if (downloadBtn) {
        downloadBtn.addEventListener('click', downloadSrt);
    }
}

function handleFileSelect(file) {
    const fileNameSpan = document.getElementById('subtitleFileName');
    const fileZone = document.getElementById('subtitleFileZone');

    if (!file) {
        selectedFile = null;
        fileNameSpan.textContent = '点击选择或拖拽音频文件';
        fileZone.classList.remove('file-zone-active');
        return;
    }

    // 校验扩展名
    const ext = '.' + file.name.split('.').pop().toLowerCase();
    if (!ALLOWED_EXTENSIONS.includes(ext)) {
        showToast('不支持的文件格式，请选择 mp3/wav/m4a/ogg/aac/flac/webm');
        return;
    }

    // 校验大小
    if (file.size > MAX_FILE_SIZE) {
        showToast('文件大小超过 100MB 限制');
        return;
    }

    selectedFile = file;
    const sizeMB = (file.size / 1024 / 1024).toFixed(1);
    fileNameSpan.textContent = `${file.name} (${sizeMB} MB)`;
    fileZone.classList.add('file-zone-active');
}

function handleTextFileSelect(file) {
    const fileNameSpan = document.getElementById('subtitleTextFileName');
    const textFileZone = document.getElementById('subtitleTextFileZone');
    const previewDiv = document.getElementById('subtitleTextPreview');
    const previewContent = document.getElementById('subtitleTextPreviewContent');

    if (!file) {
        selectedTextFile = null;
        textLines = null;
        fileNameSpan.textContent = '点击选择或拖拽文本文件 (.txt)';
        textFileZone.classList.remove('file-zone-active');
        previewDiv.classList.add('hidden');
        return;
    }

    if (!file.name.toLowerCase().endsWith('.txt')) {
        showToast('请选择 .txt 文本文件');
        return;
    }

    if (file.size > 5 * 1024 * 1024) {
        showToast('文本文件大小超过 5MB 限制');
        return;
    }

    selectedTextFile = file;
    fileNameSpan.textContent = file.name;
    textFileZone.classList.add('file-zone-active');

    const reader = new FileReader();
    reader.onload = (e) => {
        const content = e.target.result;
        const lines = content.split('\n').map(line => line.trim()).filter(line => line.length > 0);
        textLines = lines;

        const previewLines = lines.slice(0, 10);
        let previewText = previewLines.map((line, i) => `${i + 1}. ${line}`).join('\n');
        if (lines.length > 10) {
            previewText += `\n... 共 ${lines.length} 行`;
        } else {
            previewText += `\n\n共 ${lines.length} 行`;
        }
        previewContent.textContent = previewText;
        previewDiv.classList.remove('hidden');
    };
    reader.onerror = () => {
        showToast('读取文本文件失败');
        selectedTextFile = null;
        textLines = null;
    };
    reader.readAsText(file, 'UTF-8');
}

async function startSubtitleGeneration() {
    if (!selectedFile) {
        showToast('请先选择音频文件');
        return;
    }

    const submitBtn = document.getElementById('subtitleSubmitBtn');
    const statusIndicator = document.getElementById('subtitleStatusIndicator');
    const statusText = document.getElementById('subtitleStatus');
    const resultDiv = document.getElementById('subtitleResult');
    const modelSelect = document.getElementById('subtitleModelSelect');

    // 重置结果区
    resultDiv.classList.add('hidden');
    subtitleTranscription = null;

    // 更新 UI 状态
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    statusIndicator.classList.remove('hidden');
    statusIndicator.className = 'status-indicator processing';
    statusText.textContent = '正在上传音频...';

    try {
        const formData = new FormData();
        formData.append('audio', selectedFile, selectedFile.name);
        formData.append('model', modelSelect.value);

        const submitResponse = await fetch('/api/transcription/submit', {
            method: 'POST',
            body: formData
        });

        if (!submitResponse.ok) {
            const error = await submitResponse.json();
            throw new Error(error.detail || error.error || '提交任务失败');
        }

        const submitResult = await submitResponse.json();
        subtitleTaskId = submitResult.taskId;

        statusText.textContent = '正在识别中...';
        startSubtitlePolling(subtitleTaskId, modelSelect.value);

    } catch (error) {
        statusText.textContent = '提交失败';
        statusIndicator.className = 'status-indicator error';
        showToast('提交失败: ' + error.message);
        resetSubmitBtn();
    }
}

function startSubtitlePolling(taskId, model) {
    let pollCount = 0;
    const maxPolls = 300;

    if (subtitlePollInterval) {
        clearInterval(subtitlePollInterval);
        subtitlePollInterval = null;
    }

    const statusText = document.getElementById('subtitleStatus');
    const statusIndicator = document.getElementById('subtitleStatusIndicator');

    subtitlePollInterval = setInterval(async () => {
        pollCount++;

        if (pollCount > maxPolls) {
            clearInterval(subtitlePollInterval);
            subtitlePollInterval = null;
            statusText.textContent = '识别超时';
            statusIndicator.className = 'status-indicator error';
            showToast('任务处理时间过长，请稍后重试');
            resetSubmitBtn();
            return;
        }

        try {
            const response = await fetch(`/api/transcription/query/${taskId}?model=${model}`);

            if (!response.ok) {
                throw new Error('查询任务状态失败');
            }

            const result = await response.json();
            const status = result.status;

            if (status === 'SUCCEEDED') {
                clearInterval(subtitlePollInterval);
                subtitlePollInterval = null;

                if (result.fetchError) {
                    statusText.textContent = '识别完成，但获取结果失败';
                    statusIndicator.className = 'status-indicator error';
                    showToast('获取转写结果失败: ' + result.fetchError);
                    resetSubmitBtn();
                    return;
                }

                if (result.transcription) {
                    subtitleTranscription = result.transcription;
                    statusText.textContent = '识别完成';
                    statusIndicator.className = 'status-indicator success';
                    showToast('识别完成，字幕已生成');
                    renderSubtitlePreview(result.transcription);
                } else {
                    statusText.textContent = '识别完成，但结果为空';
                    statusIndicator.className = 'status-indicator error';
                    showToast('转写结果为空');
                }

                resetSubmitBtn();

            } else if (status === 'FAILED' || status === 'UNKNOWN') {
                clearInterval(subtitlePollInterval);
                subtitlePollInterval = null;
                statusText.textContent = '识别失败';
                statusIndicator.className = 'status-indicator error';
                showToast('识别失败');
                resetSubmitBtn();

            } else {
                statusText.textContent = `正在识别中... (${pollCount * 2}s)`;
            }

        } catch (error) {
            console.error('[Subtitle] 查询失败:', error);
        }
    }, 2000);
}

function resetSubmitBtn() {
    const submitBtn = document.getElementById('subtitleSubmitBtn');
    submitBtn.disabled = false;
    submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
}

function renderSubtitlePreview(transcription) {
    const resultDiv = document.getElementById('subtitleResult');
    const previewDiv = document.getElementById('subtitlePreview');
    const countSpan = document.getElementById('subtitleCount');

    // 从 transcription 中提取带时间戳的片段用于预览
    const segments = extractSegmentsForPreview(transcription);

    if (segments.length === 0) {
        previewDiv.innerHTML = '<div class="text-gray-400 text-sm">无法解析字幕内容</div>';
        countSpan.textContent = '';
        resultDiv.classList.remove('hidden');
        return;
    }

    countSpan.textContent = `(${segments.length} 条)`;

    previewDiv.innerHTML = segments.map((seg, i) => `
        <div class="flex gap-3 py-1.5 ${i > 0 ? 'border-t border-gray-50' : ''}">
            <span class="text-xs text-gray-400 font-mono whitespace-nowrap mt-0.5">${seg.timestamp}</span>
            <span class="text-sm text-gray-700">${escapeHtml(seg.text)}</span>
        </div>
    `).join('');

    resultDiv.classList.remove('hidden');
}

function extractSegmentsForPreview(transcription) {
    const segments = [];

    if (!transcription) return segments;

    // 格式 1: transcripts 数组
    if (transcription.transcripts && Array.isArray(transcription.transcripts)) {
        for (const transcript of transcription.transcripts) {
            if (transcript.sentences && Array.isArray(transcript.sentences)) {
                for (const s of transcript.sentences) {
                    const text = (s.text || '').trim();
                    if (text) {
                        segments.push({ timestamp: formatMs(s.begin_time || 0), text });
                    }
                }
            } else if (transcript.text) {
                const text = transcript.text.trim();
                if (text) {
                    segments.push({ timestamp: formatMs(transcript.begin_time || 0), text });
                }
            }
        }
        if (segments.length > 0) return segments;
    }

    // 格式 2: sentences 数组
    if (transcription.sentences && Array.isArray(transcription.sentences)) {
        for (const s of transcription.sentences) {
            const text = (s.text || s.content || '').trim();
            if (text) {
                segments.push({ timestamp: formatMs(s.begin_time || s.start_time || 0), text });
            }
        }
        if (segments.length > 0) return segments;
    }

    // 格式 3: results 数组
    if (transcription.results && Array.isArray(transcription.results)) {
        for (const r of transcription.results) {
            const text = (r.text || r.transcript || r.content || '').trim();
            if (text) {
                segments.push({ timestamp: formatMs(r.begin_time || r.start_time || 0), text });
            }
        }
        if (segments.length > 0) return segments;
    }

    // 格式 4: output 嵌套
    if (transcription.output) {
        const output = transcription.output;
        if (output.sentences && Array.isArray(output.sentences)) {
            for (const s of output.sentences) {
                const text = (s.text || s.content || '').trim();
                if (text) {
                    segments.push({ timestamp: formatMs(s.begin_time || s.start_time || 0), text });
                }
            }
            if (segments.length > 0) return segments;
        }
        if (output.text) {
            segments.push({ timestamp: '00:00:00', text: output.text.trim() });
            return segments;
        }
    }

    // 格式 5: 简单文本
    if (typeof transcription.text === 'string' && transcription.text.trim()) {
        segments.push({ timestamp: '00:00:00', text: transcription.text.trim() });
        return segments;
    }

    // 格式 6: 纯字符串
    if (typeof transcription === 'string' && transcription.trim()) {
        segments.push({ timestamp: '00:00:00', text: transcription.trim() });
    }

    return segments;
}

function formatMs(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

async function downloadSrt() {
    if (!subtitleTranscription) {
        showToast('没有可下载的字幕数据');
        return;
    }

    const downloadBtn = document.getElementById('subtitleDownloadBtn');
    downloadBtn.disabled = true;
    downloadBtn.classList.add('opacity-50');

    try {
        // 使用音频文件名生成 SRT 文件名
        let filename = 'subtitle.srt';
        if (selectedFile) {
            const baseName = selectedFile.name.replace(/\.[^/.]+$/, '');
            filename = baseName + '.srt';
        }

        const requestBody = {
            transcription: subtitleTranscription,
            filename: filename
        };
        if (textLines && textLines.length > 0) {
            requestBody.text_lines = textLines;
        }

        const response = await fetch('/api/subtitle/generate-srt', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(requestBody)
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.detail || 'SRT 生成失败');
        }

        const blob = await response.blob();
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = filename;
        document.body.appendChild(a);
        a.click();
        document.body.removeChild(a);
        URL.revokeObjectURL(url);

        showToast('SRT 文件已下载');
    } catch (error) {
        showToast('下载失败: ' + error.message);
    } finally {
        downloadBtn.disabled = false;
        downloadBtn.classList.remove('opacity-50');
    }
}

/**
 * 字幕对齐前端逻辑模块
 * 使用 302.AI 强制对齐 API，将音频与文案文本对齐生成精确时间戳的字幕
 */

import { showToast } from './ui.js';
import { setupDragAndDrop } from './utils.js';
import { MAX_FILE_SIZE, API_ENDPOINTS } from './config.js';

const ALLOWED_EXTENSIONS = ['.mp3', '.wav', '.m4a', '.ogg', '.aac', '.flac', '.webm'];

let selectedFile = null;
let selectedTextFile = null;
let textLines = null;
let srtContent = null;

export function initSubtitle() {
    const fileInput = document.getElementById('subtitleFileInput');
    const fileZone = document.getElementById('subtitleFileZone');
    const submitBtn = document.getElementById('subtitleSubmitBtn');
    const downloadBtn = document.getElementById('subtitleDownloadBtn');

    if (!fileZone || !fileInput) return;

    // 使用通用拖拽函数设置音频文件上传区
    setupDragAndDrop(fileZone, fileInput, handleFileSelect);

    // 文案文本文件上传
    const textFileInput = document.getElementById('subtitleTextFileInput');
    const textFileZone = document.getElementById('subtitleTextFileZone');

    // 使用通用拖拽函数设置文本文件上传区
    setupDragAndDrop(textFileZone, textFileInput, handleTextFileSelect);

    // 提交按钮
    if (submitBtn) {
        submitBtn.addEventListener('click', startAlignment);
    }

    // 下载按钮
    if (downloadBtn) {
        downloadBtn.disabled = true;
        downloadBtn.classList.add('opacity-50', 'cursor-not-allowed');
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

async function startAlignment() {
    if (!selectedFile) {
        showToast('请先选择音频文件');
        return;
    }

    if (!textLines || textLines.length === 0) {
        showToast('请先上传文案文本文件');
        return;
    }

    const submitBtn = document.getElementById('subtitleSubmitBtn');
    const statusIndicator = document.getElementById('subtitleStatusIndicator');
    const statusText = document.getElementById('subtitleStatus');
    const resultDiv = document.getElementById('subtitleResult');

    // 重置结果区
    resultDiv.classList.add('hidden');
    srtContent = null;

    // 更新 UI 状态
    submitBtn.disabled = true;
    submitBtn.classList.add('opacity-50', 'cursor-not-allowed');
    statusIndicator.classList.remove('hidden');
    statusIndicator.className = 'status-indicator processing';
    statusText.textContent = '正在使用 AI 强制对齐，获取精确时间戳...';

    // 启动计时器，提供进度感知
    const startTime = Date.now();
    const progressInterval = setInterval(() => {
        const elapsed = Math.floor((Date.now() - startTime) / 1000);
        statusText.textContent = `正在使用 AI 强制对齐... (${elapsed}s)`;
    }, 1000);

    try {
        const alignFormData = new FormData();
        alignFormData.append('audio', selectedFile, selectedFile.name);
        alignFormData.append('text_lines', textLines.join('\n'));

        const alignResponse = await fetch(API_ENDPOINTS.SUBTITLE_ALIGN, {
            method: 'POST',
            body: alignFormData
        });

        if (!alignResponse.ok) {
            const errorData = await alignResponse.json().catch(() => ({}));
            throw new Error(errorData.detail || errorData.error || `对齐请求失败 (HTTP ${alignResponse.status})`);
        }

        const alignResult = await alignResponse.json();

        if (alignResult.success && alignResult.srt_content) {
            srtContent = alignResult.srt_content;
            renderSubtitlePreview(alignResult.srt_content);
            statusText.textContent = 'AI 强制对齐完成 ✓';
            statusIndicator.className = 'status-indicator success';
            showToast('字幕对齐完成');
            // 启用下载按钮
            const downloadBtn = document.getElementById('subtitleDownloadBtn');
            if (downloadBtn) {
                downloadBtn.disabled = false;
                downloadBtn.classList.remove('opacity-50', 'cursor-not-allowed');
            }
        } else {
            throw new Error(alignResult.error || '对齐失败，未返回有效结果');
        }
    } catch (err) {
        console.error('[Subtitle Align] 对齐失败:', err);
        statusText.textContent = '对齐失败';
        statusIndicator.className = 'status-indicator error';
        showToast('对齐失败: ' + err.message);
    } finally {
        clearInterval(progressInterval);
        submitBtn.disabled = false;
        submitBtn.classList.remove('opacity-50', 'cursor-not-allowed');
    }
}

function renderSubtitlePreview(srtText) {
    const resultDiv = document.getElementById('subtitleResult');
    const previewDiv = document.getElementById('subtitlePreview');
    const countSpan = document.getElementById('subtitleCount');

    if (!srtText) {
        previewDiv.innerHTML = '<div class="text-gray-400 text-sm">无法解析字幕内容</div>';
        countSpan.textContent = '';
        resultDiv.classList.remove('hidden');
        return;
    }

    // 解析 SRT 格式字符串
    const lines = srtText.trim().split('\n');
    const subtitleBlocks = [];
    let currentBlock = {};

    for (let i = 0; i < lines.length; i++) {
        const line = lines[i].trim();

        if (line === '') {
            // 空行表示一个字幕块结束
            if (currentBlock.index && currentBlock.time && currentBlock.text) {
                subtitleBlocks.push(currentBlock);
            }
            currentBlock = {};
        } else if (!currentBlock.index) {
            // 第一行是序号
            currentBlock.index = line;
        } else if (!currentBlock.time) {
            // 第二行是时间
            currentBlock.time = line;
        } else {
            // 第三行及以后是字幕文本
            if (!currentBlock.text) {
                currentBlock.text = line;
            } else {
                currentBlock.text += '<br>' + line;
            }
        }
    }

    // 添加最后一个块
    if (currentBlock.index && currentBlock.time && currentBlock.text) {
        subtitleBlocks.push(currentBlock);
    }

    // 生成 HTML
    let html = '';
    subtitleBlocks.forEach(block => {
        html += `
            <div class="subtitle-item mb-4 p-3 bg-gray-50 rounded border border-gray-200">
                <div class="subtitle-index text-blue-600 font-bold text-sm mb-1">${block.index}</div>
                <div class="subtitle-time text-gray-500 text-xs mb-2 font-mono">${block.time}</div>
                <div class="subtitle-text text-gray-800 text-sm leading-relaxed">${block.text}</div>
            </div>
        `;
    });

    countSpan.textContent = `共 ${subtitleBlocks.length} 条字幕`;
    previewDiv.innerHTML = html || '<div class="text-gray-400 text-sm">无法解析字幕内容</div>';

    resultDiv.classList.remove('hidden');
}


async function downloadSrt() {
    if (!srtContent) {
        showToast('没有可下载的字幕数据，请先执行对齐');
        return;
    }

    const downloadBtn = document.getElementById('subtitleDownloadBtn');
    downloadBtn.disabled = true;
    downloadBtn.classList.add('opacity-50');

    try {
        let filename = 'subtitle.srt';
        if (selectedFile) {
            const baseName = selectedFile.name.replace(/\.[^/.]+$/, '');
            filename = baseName + '.srt';
        }

        // 添加 UTF-8 BOM 确保 Windows 兼容
        const bom = new Uint8Array([0xEF, 0xBB, 0xBF]);
        const blob = new Blob([bom, srtContent], { type: 'text/plain;charset=utf-8' });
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

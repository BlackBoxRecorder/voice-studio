/**
 * 工具函数模块
 */

export function escapeHtml(text) {
    const div = document.createElement('div');
    div.textContent = text;
    return div.innerHTML;
}

export function formatFileSize(bytes) {
    if (bytes === 0) return '0 Bytes';
    const k = 1024;
    const sizes = ['Bytes', 'KB', 'MB', 'GB'];
    const i = Math.floor(Math.log(bytes) / Math.log(k));
    return parseFloat((bytes / Math.pow(k, i)).toFixed(2)) + ' ' + sizes[i];
}

export function formatDuration(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function formatTime(ms) {
    const totalSeconds = Math.floor(ms / 1000);
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return `${String(hours).padStart(2, '0')}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
}

export function floatToInt16(floatArray) {
    const int16Array = new Int16Array(floatArray.length);
    for (let i = 0; i < floatArray.length; i++) {
        const s = Math.max(-1, Math.min(1, floatArray[i]));
        int16Array[i] = s < 0 ? s * 0x8000 : s * 0x7FFF;
    }
    return int16Array;
}

export function int16ToBase64(int16Array) {
    const bytes = new Uint8Array(int16Array.buffer);
    let binary = '';
    for (let i = 0; i < bytes.byteLength; i++) {
        binary += String.fromCharCode(bytes[i]);
    }
    return btoa(binary);
}

export function similarity(str1, str2) {
    const longer = str1.length > str2.length ? str1 : str2;
    const shorter = str1.length > str2.length ? str2 : str1;
    if (longer.length === 0) return 1.0;
    const distance = levenshteinDistance(longer, shorter);
    return (longer.length - distance) / longer.length;
}

function levenshteinDistance(str1, str2) {
    const matrix = [];
    for (let i = 0; i <= str2.length; i++) {
        matrix[i] = [i];
    }
    for (let j = 0; j <= str1.length; j++) {
        matrix[0][j] = j;
    }
    for (let i = 1; i <= str2.length; i++) {
        for (let j = 1; j <= str1.length; j++) {
            if (str2[i - 1] === str1[j - 1]) {
                matrix[i][j] = matrix[i - 1][j - 1];
            } else {
                matrix[i][j] = Math.min(
                    matrix[i - 1][j - 1] + 1,
                    matrix[i][j - 1] + 1,
                    matrix[i - 1][j] + 1
                );
            }
        }
    }
    return matrix[str2.length][str1.length];
}

export function normalizePunctuation(text) {
    if (text.endsWith('\u{FF0C}')) {
        text = text.slice(0, -1) + '\u{3002}';
    }
    if (text.endsWith(',')) {
        text = text.slice(0, -1) + '\u{3002}';
    }
    const lastChar = text[text.length - 1];
    const hasEndingPunctuation = /[\u{3002}\u{FF01}\u{FF1F}.!?]/u.test(lastChar);
    if (!hasEndingPunctuation && text.length > 0) {
        text += '\u{3002}';
    }
    return text;
}

export function isSimilarText(text1, text2) {
    if (!text1 || !text2) return false;
    if (text1 === text2) return true;
    const minLen = Math.min(text1.length, text2.length);
    if (minLen >= 4) {
        const longer = text1.length > text2.length ? text1 : text2;
        const shorter = text1.length > text2.length ? text2 : text1;
        if (longer.includes(shorter)) return true;
    }
    return false;
}

/**
 * 为文件上传区域设置拖拽事件处理
 * @param {HTMLElement} dropZone - 拖拽区域元素
 * @param {HTMLInputElement} fileInput - 文件输入元素
 * @param {Function} onFileSelected - 文件选择回调
 * @param {string} activeClass - 拖拽激活时的 CSS 类名 (默认 'border-primary-400')
 */
export function setupDragAndDrop(dropZone, fileInput, onFileSelected, activeClass = 'border-primary-400') {
    if (!dropZone || !fileInput) return;
    
    dropZone.addEventListener('click', () => fileInput.click());
    
    dropZone.addEventListener('dragover', (e) => {
        e.preventDefault();
        dropZone.classList.add(activeClass);
    });
    
    dropZone.addEventListener('dragleave', () => {
        dropZone.classList.remove(activeClass);
    });
    
    dropZone.addEventListener('drop', (e) => {
        e.preventDefault();
        dropZone.classList.remove(activeClass);
        if (e.dataTransfer.files.length > 0) {
            onFileSelected(e.dataTransfer.files[0]);
        }
    });
    
    fileInput.addEventListener('change', (e) => {
        if (e.target.files.length > 0) {
            onFileSelected(e.target.files[0]);
        }
    });
}

/**
 * 创建轮询任务
 * @param {Object} options
 * @param {Function} options.queryFn - 查询函数，返回 Promise<{status, data}>
 * @param {Function} options.onSuccess - 成功回调
 * @param {Function} options.onFailed - 失败回调
 * @param {Function} options.onTimeout - 超时回调
 * @param {Function} [options.onProgress] - 进度回调
 * @param {number} [options.interval=2000] - 轮询间隔 ms
 * @param {number} [options.maxPolls=300] - 最大轮询次数
 * @returns {number} interval ID
 */
export function createPollingTask({ queryFn, onSuccess, onFailed, onTimeout, onProgress, interval = 2000, maxPolls = 300 }) {
    let pollCount = 0;
    
    const intervalId = setInterval(async () => {
        pollCount++;
        if (pollCount > maxPolls) {
            clearInterval(intervalId);
            onTimeout();
            return;
        }
        
        try {
            const result = await queryFn();
            if (result.status === 'SUCCEEDED') {
                clearInterval(intervalId);
                onSuccess(result);
            } else if (result.status === 'FAILED' || result.status === 'UNKNOWN') {
                clearInterval(intervalId);
                onFailed(result);
            } else if (onProgress) {
                onProgress(pollCount, maxPolls);
            }
        } catch (error) {
            console.error('轮询查询失败:', error);
            // 继续轮询，不因单次查询失败中断
        }
    }, interval);
    
    return intervalId;
}

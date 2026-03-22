/**
 * 声音克隆前端逻辑模块
 */

import { showToast } from './ui.js';
import { setCustomVoices, toggleVoiceList } from './tts.js';

let currentPlayingBtn = null;

export function initVoiceClone() {
    // 文件选择区域
    const enrollFileInput = document.getElementById('enrollFileInput');
    const enrollFileZone = document.getElementById('enrollFileZone');

    if (enrollFileZone && enrollFileInput) {
        enrollFileZone.addEventListener('click', () => enrollFileInput.click());

        enrollFileInput.addEventListener('change', function () {
            const fileName = this.files[0] ? this.files[0].name : '点击选择或拖拽音频文件';
            document.getElementById('enrollFileName').innerText = fileName;
            const zone = document.getElementById('enrollFileZone');
            if (this.files[0]) {
                zone.classList.add('file-zone-active');
            } else {
                zone.classList.remove('file-zone-active');
            }
        });
    }

    // 前缀校验
    const prefixInput = document.getElementById('enrollPrefix');
    if (prefixInput) {
        prefixInput.addEventListener('input', validatePrefix);
    }

    // 克隆按钮
    const enrollBtn = document.getElementById('enrollBtn');
    if (enrollBtn) {
        enrollBtn.addEventListener('click', startEnroll);
    }

    // 刷新列表按钮
    const refreshBtn = document.getElementById('refreshVoicesBtn');
    if (refreshBtn) {
        refreshBtn.addEventListener('click', refreshVoiceList);
    }

    // 初始加载
    refreshVoiceList();
}

function validatePrefix() {
    const prefix = document.getElementById('enrollPrefix').value;
    const errorSpan = document.getElementById('enrollPrefixError');
    const btn = document.getElementById('enrollBtn');

    const isValid = /^[a-zA-Z0-9]+$/.test(prefix) && prefix.length < 10;

    if (isValid) {
        errorSpan.classList.add('hidden');
        btn.disabled = false;
        btn.classList.remove('opacity-50', 'cursor-not-allowed');
    } else {
        errorSpan.classList.remove('hidden');
        btn.disabled = true;
        btn.classList.add('opacity-50', 'cursor-not-allowed');
    }
    return isValid;
}

async function uploadFile(file) {
    const formData = new FormData();
    formData.append('file', file);
    const resp = await fetch('/api/upload/', { method: 'POST', body: formData });
    const data = await resp.json();
    if (data.status !== 'success') throw new Error(data.detail || '上传失败');
    return data.url;
}

async function startEnroll() {
    if (!validatePrefix()) return;
    const fileInput = document.getElementById('enrollFileInput');
    const prefix = document.getElementById('enrollPrefix').value;
    const model = 'cosyvoice-v3-plus';
    const btn = document.getElementById('enrollBtn');

    if (!fileInput.files[0]) return showToast('请先选择参考音频文件');

    try {
        btn.disabled = true;
        btn.textContent = '正在上传...';

        const audioUrl = await uploadFile(fileInput.files[0]);

        btn.textContent = '正在创建音色...';

        const resp = await fetch('/api/voice-enroll/', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ audio_url: audioUrl, prefix, target_model: model })
        });

        const data = await resp.json();
        if (!resp.ok) {
            throw new Error(data.detail || '创建参考音频失败');
        }
        const voiceId = data.voice_id;

        btn.textContent = '正在轮询状态...';
        const pollResp = await fetch(`/api/voice-enroll/${voiceId}/poll-status`);
        const pollData = await pollResp.json();

        if (pollData.status === 'completed') {
            showToast('音色克隆成功！');
            refreshVoiceList();
        } else {
            showToast('状态异常: ' + pollData.message);
        }
    } catch (e) {
        showToast('异常: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = '上传并克隆音色';
    }
}

function resetPreviewBtn() {
    if (currentPlayingBtn) {
        currentPlayingBtn.innerHTML = `
            <svg class="w-3.5 h-3.5 mr-1" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"></path>
            </svg>
            试听
        `;
        currentPlayingBtn.classList.remove('text-red-500', 'hover:text-red-700');
        currentPlayingBtn.classList.add('text-primary-600', 'hover:text-primary-700');
        currentPlayingBtn = null;
    }
}

export async function refreshVoiceList() {
    resetPreviewBtn();
    const player = document.getElementById('preview-player');
    if (player) player.pause();

    try {
        const resp = await fetch('/api/voice-enroll/');
        const data = await resp.json();
        const rawVoices = data.voices || [];

        const container = document.getElementById('voiceListContainer');
        container.innerHTML = rawVoices.length ? '' : '<div class="text-gray-400 text-sm">暂无自定义音色</div>';

        const voicePromises = rawVoices.map(async (v) => {
            const voice_id = typeof v === 'string' ? v : (v.voice_id || v.id);
            try {
                const detailResp = await fetch(`/api/voice-enroll/${voice_id}`);
                const detailData = await detailResp.json();

                const parts = voice_id.split('-');
                const parsedPrefix = parts.length >= 2 ? parts[parts.length - 2] : '未知';

                return {
                    voice_id: voice_id,
                    prefix: parsedPrefix,
                    resource_link: detailData.voice_details?.resource_link || ''
                };
            } catch (err) {
                console.error(`获取音色 ${voice_id} 详情失败`, err);
                return { voice_id: voice_id, prefix: '获取失败', resource_link: '' };
            }
        });

        const voices = await Promise.all(voicePromises);

        voices.forEach(v => {
            const div = document.createElement('div');
            div.className = 'flex items-center justify-between p-3 bg-white rounded-lg hover:bg-gray-50 transition-colors border border-gray-100';
            div.innerHTML = `
                <div class="flex flex-col">
                    <span class="text-sm font-medium text-gray-700">${v.prefix}</span>
                    <span class="text-[10px] text-gray-400 font-mono">${v.voice_id}</span>
                </div>
                <div class="flex items-center space-x-3">
                    ${v.resource_link ? `
                        <button class="preview-btn text-primary-600 hover:text-primary-700 text-xs flex items-center font-medium" data-url="${v.resource_link}">
                            <svg class="w-3.5 h-3.5 mr-1" fill="currentColor" viewBox="0 0 20 20">
                                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM9.555 7.168A1 1 0 008 8v4a1 1 0 001.555.832l3-2a1 1 0 000-1.664l-3-2z" clip-rule="evenodd"></path>
                            </svg>
                            试听
                        </button>
                    ` : ''}
                    <button class="delete-btn text-red-500 hover:text-red-700 text-xs font-medium" data-id="${v.voice_id}">删除</button>
                </div>
            `;
            container.appendChild(div);
        });

        // 绑定事件
        container.querySelectorAll('.preview-btn').forEach(btn => {
            btn.addEventListener('click', () => playPreview(btn, btn.dataset.url));
        });
        container.querySelectorAll('.delete-btn').forEach(btn => {
            btn.addEventListener('click', () => deleteVoice(btn.dataset.id));
        });

        // 更新 TTS 下拉列表
        setCustomVoices(voices);
        toggleVoiceList();
    } catch (e) {
        console.error('加载音色列表失败', e);
    }
}

function playPreview(btn, url) {
    let player = document.getElementById('preview-player');
    if (!player) {
        player = document.createElement('audio');
        player.id = 'preview-player';
        player.style.display = 'none';
        document.body.appendChild(player);
        player.onended = () => resetPreviewBtn();
    }

    if (currentPlayingBtn === btn && !player.paused) {
        player.pause();
        resetPreviewBtn();
        return;
    }

    if (currentPlayingBtn) {
        resetPreviewBtn();
    }

    player.src = url;
    player.play().then(() => {
        currentPlayingBtn = btn;
        btn.innerHTML = `
            <svg class="w-3.5 h-3.5 mr-1" fill="currentColor" viewBox="0 0 20 20">
                <path fill-rule="evenodd" d="M10 18a8 8 0 100-16 8 8 0 000 16zM8 8h4v4H8V8z" clip-rule="evenodd"></path>
            </svg>
            停止
        `;
        btn.classList.remove('text-primary-600', 'hover:text-primary-700');
        btn.classList.add('text-red-500', 'hover:text-red-700');
    }).catch(err => console.error('播放失败:', err));
}

async function deleteVoice(id) {
    if (!confirm('确定删除该音色吗？')) return;
    try {
        await fetch(`/api/voice-enroll/${id}`, { method: 'DELETE' });
        showToast('已删除');
        refreshVoiceList();
    } catch (e) {
        showToast('删除失败: ' + e.message);
    }
}

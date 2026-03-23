/**
 * TTS 前端逻辑模块
 */

import { BASIC_VOICES, API_ENDPOINTS } from './config.js';
import { showToast } from './ui.js';

// 自定义音色缓存
let customVoices = [];

export function setCustomVoices(voices) {
    customVoices = voices;
}

export function getCustomVoices() {
    return customVoices;
}

export function initTTS() {
    // 音色模式切换
    document.querySelectorAll('input[name="ttsMode"]').forEach(radio => {
        radio.addEventListener('change', toggleVoiceList);
    });

    // 合成按钮
    const ttsBtn = document.getElementById('ttsBtn');
    if (ttsBtn) {
        ttsBtn.addEventListener('click', startTTS);
    }

    // 初始化音色列表
    toggleVoiceList();
}

export function toggleVoiceList() {
    const modeRadio = document.querySelector('input[name="ttsMode"]:checked');
    const mode = modeRadio ? modeRadio.value : 'basic';
    const select = document.getElementById('voiceSelect');
    if (!select) return;

    select.innerHTML = '';

    const list = mode === 'basic' ? BASIC_VOICES : customVoices;
    list.forEach(v => {
        const opt = document.createElement('option');
        opt.value = mode === 'basic' ? v.id : v.voice_id;
        opt.innerText = mode === 'basic' ? v.name : `${v.prefix} (${v.voice_id})`;
        select.appendChild(opt);
    });

    if (list.length === 0 && mode === 'custom') {
        const opt = document.createElement('option');
        opt.value = '';
        opt.innerText = '暂无自定义音色，请先克隆';
        opt.disabled = true;
        select.appendChild(opt);
    }
}

async function startTTS() {
    const text = document.getElementById('ttsText').value;
    const voice = document.getElementById('voiceSelect').value;
    const modeRadio = document.querySelector('input[name="ttsMode"]:checked');
    const mode = modeRadio ? modeRadio.value : 'basic';
    const btn = document.getElementById('ttsBtn');
    const playerContainer = document.getElementById('ttsPlayerContainer');
    const player = document.getElementById('ttsPlayer');

    if (!text) return showToast('请输入文本');
    if (!voice) return showToast('请先选择或创建一个音色');

    try {
        btn.disabled = true;
        btn.textContent = '合成中...';

        const endpoint = mode === 'basic' ? API_ENDPOINTS.TTS_BASIC : API_ENDPOINTS.TTS_CUSTOM;
        const payload = mode === 'basic' ? { text, voice } : { text, voice_id: voice };

        const resp = await fetch(endpoint, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify(payload)
        });

        if (!resp.ok) {
            const errData = await resp.json();
            throw new Error(errData.detail || '合成失败');
        }

        const data = await resp.json();
        if (data.output_file) {
            player.src = data.output_file;
            playerContainer.classList.remove('hidden');
            player.play();
            showToast('合成成功');
        } else {
            showToast('合成失败：未返回音频文件');
        }
    } catch (e) {
        showToast('合成异常: ' + e.message);
    } finally {
        btn.disabled = false;
        btn.textContent = '合成语音';
    }
}

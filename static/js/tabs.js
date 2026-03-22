/**
 * Tab 切换模块
 */

const TAB_IDS = ['asr', 'tts', 'clone', 'subtitle'];

export function initTabs() {
    TAB_IDS.forEach(id => {
        const tabBtn = document.getElementById(`tab-${id}`);
        if (tabBtn) {
            tabBtn.addEventListener('click', () => switchTab(id));
        }
    });
}

export function switchTab(tabId) {
    // 隐藏所有 section
    TAB_IDS.forEach(id => {
        const section = document.getElementById(`section-${id}`);
        const tab = document.getElementById(`tab-${id}`);
        if (section) section.classList.add('hidden');
        if (tab) {
            tab.classList.remove('tab-active');
            tab.classList.add('tab-inactive');
        }
    });

    // 显示目标 section
    const targetSection = document.getElementById(`section-${tabId}`);
    const targetTab = document.getElementById(`tab-${tabId}`);
    if (targetSection) targetSection.classList.remove('hidden');
    if (targetTab) {
        targetTab.classList.remove('tab-inactive');
        targetTab.classList.add('tab-active');
    }
}

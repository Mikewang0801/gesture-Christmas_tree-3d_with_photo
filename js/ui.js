/**
 * 界面控制：全简体中文交互界面、底部风格切换坞、祝福语定制、圣诞倒计时、
 * 许愿签卡片、Toast 提示、操作指南与键盘快捷键。
 */
import { CONFIG, STATE } from './config.js';
import { THEMES, getThemeById } from './themes.js';
import { getPhotoPage, handleImageUpload, setPhotoPage } from './photos.js';
import { initAlbum } from './album.js';
import { saveImage } from './capture.js';
import { isDemoMode } from './demo.js';
import { initMemorial } from './memorial.js';
import { applySocial, canTheme, claimInvite, getEntitlement, getInviteInfo, getInviteToken, getUserInfo, isSelfHosted, redeemCode, restoreUser, tierLabel } from './entitlements.js';

const SEEN_KEY = 'starwish-tree:onboarded-v2';

let statusEl = null;
let debugEl = null;
let onboardingEl = null;
let settingsEl = null;
let titleEl = null;
let countdownEl = null;
let focusBarEl = null;
let toastEl = null;
let wishCardEl = null;
let styleDockEl = null;

let musicBtn = null;
let heartBtn = null;
let greetingInput = null;
let watermarkCheck = null;
let twoHandsCheck = null;
let countdownCheck = null;
let partyCheck = null;
let micBtn = null;

let uiActions = {};
let toastTimer = null;
let wishTimer = null;
let countdownTimer = null;
let interactionTimer = null;

export function initUI(actions = {}) {
    uiActions = actions;

    statusEl = document.getElementById('status-info');
    debugEl = document.getElementById('debug-info');
    onboardingEl = document.getElementById('onboarding');
    settingsEl = document.getElementById('settings-modal');
    titleEl = document.getElementById('main-title');
    countdownEl = document.getElementById('countdown-bar');
    focusBarEl = document.getElementById('focus-bar');
    toastEl = document.getElementById('toast');
    wishCardEl = document.getElementById('wish-card');
    styleDockEl = document.getElementById('style-dock');

    musicBtn = document.getElementById('music-btn');
    heartBtn = document.getElementById('heart-btn');
    greetingInput = document.getElementById('input-greeting');
    watermarkCheck = document.getElementById('toggle-watermark');
    twoHandsCheck = document.getElementById('toggle-twohands');
    countdownCheck = document.getElementById('toggle-countdown');
    partyCheck = document.getElementById('toggle-party');
    micBtn = document.getElementById('toggle-mic');

    buildStyleDock();
    initAlbum(() => syncModeUI(STATE.mode));
    bindButtons(initMemorial());
    bindSettings();
    setupTitleTripleClick();

    bindEntitlements();
    window.addEventListener('keydown', onKeyDown);

    syncGreetingUI(STATE.greeting);
    syncThemeUI(getThemeById(STATE.themeId));
    syncModeUI(STATE.mode);
    syncSettingsUI();

    if (!isDemoMode() && !hasSeenOnboarding()) {
        toggleOnboarding(true);
    }
}

function buildStyleDock() {
    if (!styleDockEl) return;
    styleDockEl.innerHTML = '';

    THEMES.forEach((theme, index) => {
        const keyHint = index === 9 ? '0' : String(index + 1);
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'style-pill';
        btn.dataset.themeId = theme.id;
        btn.title = `${theme.name}（${theme.shortTag} · 快捷键 ${keyHint}）`;

        const dot = document.createElement('span');
        dot.className = 'style-dot';
        dot.style.background = `linear-gradient(135deg, ${theme.swatches[0]}, ${theme.swatches[1]})`;

        const label = document.createElement('span');
        label.textContent = theme.name;

        const lock = document.createElement('span');
        lock.className = 'style-lock';
        lock.textContent = '锁';
        btn.append(dot, label, lock);
        btn.addEventListener('click', () => {
            uiActions.selectTheme?.(theme.id);
        });
        styleDockEl.appendChild(btn);
    });
}

function bindButtons(refreshMemorial) {
    const maxPhotos = CONFIG.photos.maxCount;
    const quota = document.getElementById('photo-limit');
    const pageButton = document.getElementById('photo-page-btn');
    function syncPhotos() {
        const { count, page, pages } = getPhotoPage();
        quota.textContent = ` ${count}/${maxPhotos}`;
        pageButton.hidden = pages < 2;
        pageButton.textContent = `换一组 · ${page + 1}/${pages}`;
        syncModeUI(STATE.mode);
        refreshMemorial();
    }
    document.addEventListener('photoschange', syncPhotos);
    syncPhotos();
    pageButton.addEventListener('click', () => {
        uiActions.setMode?.('TREE');
        setPhotoPage(getPhotoPage().page + 1);
    });

    const importPhotos = async (event) => {
        const { added, failed, skipped } = await handleImageUpload(event);
        const count = getPhotoPage().count;
        const messages = [`已导入 ${added} 张 · ${count}/${maxPhotos}`];
        if (failed) messages.push(`${failed} 张无法读取`);
        if (skipped) messages.push(`相册已满，跳过 ${skipped} 张`);
        if (!added && !failed && !skipped) messages.push('请选择可读取的图片');
        showToast(messages.join(' · '), 3400);
    };
    document.getElementById('file-input')?.addEventListener('change', importPhotos);
    document.getElementById('folder-input')?.addEventListener('change', importPhotos);

    document.getElementById('save-btn')?.addEventListener('click', onSave);
    document.getElementById('help-btn')?.addEventListener('click', () => toggleOnboarding(true));
    document.getElementById('onboarding-close')?.addEventListener('click', () => toggleOnboarding(false));

    musicBtn?.addEventListener('click', () => uiActions.toggleMusic?.());
    document.getElementById('music-next-btn')?.addEventListener('click', () => uiActions.nextTrack?.());
    document.getElementById('firework-btn')?.addEventListener('click', () => uiActions.triggerFireworks?.());
    heartBtn?.addEventListener('click', () => uiActions.toggleHeartMode?.());

    document.getElementById('focus-prev')?.addEventListener('click', () => uiActions.stepFocus?.(-1));
    document.getElementById('focus-next')?.addEventListener('click', () => uiActions.stepFocus?.(1));
    document.getElementById('focus-exit')?.addEventListener('click', () => uiActions.setMode?.('TREE'));
}

function bindSettings() {
    document.getElementById('settings-btn')?.addEventListener('click', () => toggleSettings(true));
    document.getElementById('settings-close')?.addEventListener('click', () => toggleSettings(false));

    greetingInput?.addEventListener('input', (e) => {
        const val = e.target.value.slice(0, 24);
        uiActions.setGreeting?.(val || '圣诞快乐', true);
    });

    document.getElementById('reset-greeting-btn')?.addEventListener('click', () => {
        uiActions.resetGreeting?.();
    });

    watermarkCheck?.addEventListener('change', (e) => {
        STATE.showWatermark = e.target.checked;
    });

    twoHandsCheck?.addEventListener('change', (e) => {
        STATE.twoHandsEnabled = e.target.checked;
        showToast(STATE.twoHandsEnabled ? '已开启双手比心与击掌彩蛋' : '已关闭双手彩蛋以节省性能');
    });

    countdownCheck?.addEventListener('change', (e) => {
        setCountdownVisible(e.target.checked);
    });

    partyCheck?.addEventListener('change', (e) => {
        STATE.partyMode = e.target.checked;
        showToast(STATE.partyMode ? '灯光节拍律动已开启' : '已切换为柔和呼吸光效');
    });

    micBtn?.addEventListener('click', () => uiActions.toggleMicBlow?.());

    document.getElementById('audio-input')?.addEventListener('change', (e) => {
        const file = e.target.files?.[0];
        e.target.value = '';
        if (file) {
            uiActions.loadCustomAudio?.(file);
        }
    });

    document.getElementById('copy-share-btn')?.addEventListener('click', async () => {
        const url = new URL(location.href);
        url.searchParams.set('style', STATE.themeId);
        url.searchParams.set('wish', STATE.greeting || '圣诞快乐');
        url.searchParams.delete('demo');
        try {
            await navigator.clipboard.writeText(url.toString());
            showToast('专属圣诞树分享链接已复制');
        } catch {
            showToast('请从地址栏复制当前分享链接');
        }
    });
}

function setupTitleTripleClick() {
    if (!titleEl) return;
    let clicks = 0;
    let resetTimer = null;
    titleEl.addEventListener('click', () => {
        clicks++;
        clearTimeout(resetTimer);
        resetTimer = setTimeout(() => { clicks = 0; }, 550);
        if (clicks >= 3) {
            clicks = 0;
            setCountdownVisible(!STATE.countdownVisible);
        }
    });
}

/* ---------- 倒计时 ---------- */

export function setCountdownVisible(visible) {
    STATE.countdownVisible = visible;
    if (countdownCheck) countdownCheck.checked = visible;
    if (!countdownEl) return;

    countdownEl.hidden = !visible;
    if (countdownTimer) {
        clearInterval(countdownTimer);
        countdownTimer = null;
    }
    if (visible) {
        updateCountdownText();
        countdownTimer = setInterval(updateCountdownText, 1000);
        showToast('已开启圣诞倒计时');
    }
}

function updateCountdownText() {
    if (!countdownEl) return;
    const now = new Date();
    const year = now.getFullYear();
    const xmas = new Date(year, 11, 25, 0, 0, 0);

    if (now.getMonth() === 11 && now.getDate() === 25) {
        countdownEl.textContent = '🎄 今天就是圣诞节 · 祝你节日快乐！';
        return;
    }

    const target = now > xmas ? new Date(year + 1, 11, 25, 0, 0, 0) : xmas;
    const diff = Math.max(0, target - now);
    const days = Math.floor(diff / 86400000);
    const hours = Math.floor((diff % 86400000) / 3600000);
    const mins = Math.floor((diff % 3600000) / 60000);
    const secs = Math.floor((diff % 60000) / 1000);

    countdownEl.textContent = `距离圣诞节还有 ${days} 天 ${String(hours).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
}

/* ---------- 弹窗控制 ---------- */

function hasSeenOnboarding() {
    try {
        return localStorage.getItem(SEEN_KEY) === '1';
    } catch {
        return false;
    }
}

export function toggleOnboarding(show) {
    if (!onboardingEl) return;
    onboardingEl.hidden = !show;
    if (show) return;
    try {
        localStorage.setItem(SEEN_KEY, '1');
    } catch {
        // 隐私模式静默跳过
    }
}

export function toggleSettings(show) {
    if (!settingsEl) return;
    if (show) syncSettingsUI();
    settingsEl.hidden = !show;
}

/* ---------- UI 同步 ---------- */

export function syncThemeUI(theme) {
    if (!styleDockEl || !theme) return;
    styleDockEl.querySelectorAll('.style-pill').forEach((btn) => {
        btn.classList.toggle('active', btn.dataset.themeId === theme.id);
        btn.classList.toggle('locked', !canTheme(btn.dataset.themeId));
    });
    syncEntitlementUI();
}

function syncEntitlementUI() {
    const panel = document.querySelector('.entitlement-panel');
    if (panel) panel.hidden = isSelfHosted();
    if (isSelfHosted()) return;
    const el = document.getElementById('entitlement-status');
    if (!el) return;
    const e = getEntitlement();
    const photo = e.tier === 'full' || e.tier === 'bundle' ? '纪念照片不限次' : `纪念照片剩余 ${e.photo_exports_left} 次${e.photo_no_watermark_left ? ` · 无水印 ${e.photo_no_watermark_left} 次` : ''}`;
    el.textContent = `当前：${tierLabel(e.tier)} · ${photo} · 海报 ${e.poster_credits} 次 · 短片 ${e.video_credits} 次`;
    const userEl = document.getElementById('user-info');
    const info = getUserInfo();
    const userId = e.user_id || info.user_id;
    if (userEl) {
        userEl.textContent = userId
            ? `用户 ID：${userId}${info.recovery_code ? ` · 恢复码：${info.recovery_code}` : ''}`
            : '兑换后会生成用户 ID 和恢复码。';
    }
    const box = document.getElementById('current-user-box');
    if (box) {
        box.hidden = !userId;
        const idInput = document.getElementById('current-user-id');
        const codeInput = document.getElementById('current-recovery-code');
        const copyCodeBtn = document.getElementById('copy-recovery-btn');
        if (idInput) idInput.value = userId || '';
        if (codeInput) codeInput.value = info.recovery_code || '恢复码仅在生成它的设备上显示';
        if (copyCodeBtn) copyCodeBtn.disabled = !info.recovery_code;
    }
}

async function syncInviteUI() {
    if (isSelfHosted()) return;
    const linkEl = document.getElementById('invite-link');
    if (!linkEl) return;
    const claimEl = document.getElementById('invite-claim');
    if (claimEl) claimEl.hidden = !getInviteToken() || sessionStorage.getItem('invite_submitted') === getInviteToken();
    try {
        const info = await getInviteInfo();
        linkEl.value = `${location.origin}/?invite=${info.token}`;
        const progressEl = document.getElementById('invite-progress');
        if (progressEl) {
            const base = info.count > 0 && info.count % 2 === 0
                ? `已邀请 ${info.count} 人，已得 ${info.rewards.length} 个全解锁码，再邀 2 人得下一个。`
                : `已邀请 ${info.count} 人，还差 ${info.next_needed} 人得全解锁码。`;
            progressEl.textContent = info.pending > 0 ? `${base}（${info.pending} 人待审核）` : base;
        }
        const rewardsEl = document.getElementById('invite-rewards');
        if (rewardsEl) {
            rewardsEl.innerHTML = '';
            info.rewards.forEach((reward) => {
                const row = document.createElement('div');
                row.className = 'setting-input-group';
                const input = document.createElement('input');
                input.type = 'text';
                input.readOnly = true;
                input.value = reward.code;
                input.setAttribute('aria-label', '邀请奖励全解锁码');
                const btn = document.createElement('button');
                btn.className = 'upload-btn btn-compact';
                btn.type = 'button';
                btn.textContent = '兑换';
                btn.addEventListener('click', async () => {
                    try {
                        await redeemCode(reward.code);
                        showToast('兑换成功，权益已更新');
                        void syncInviteUI();
                    } catch (error) {
                        showToast(error.message || '兑换失败');
                    }
                });
                row.append(input, btn);
                rewardsEl.append(row);
            });
        }
    } catch {
        const progressEl = document.getElementById('invite-progress');
        if (progressEl) progressEl.textContent = '邀请进度暂时读不到，稍后再试。';
    }
}

function bindEntitlements() {
    void syncInviteUI();
    document.getElementById('invite-copy-btn')?.addEventListener('click', async () => {
        const linkEl = document.getElementById('invite-link');
        if (!linkEl?.value) return;
        try {
            await navigator.clipboard.writeText(linkEl.value);
            showToast('邀请链接已复制');
        } catch {
            linkEl.select();
            showToast('已选中链接，长按复制');
        }
    });
    document.getElementById('invite-claim-btn')?.addEventListener('click', async () => {
        const platform = document.getElementById('invite-platform')?.value;
        const account = document.getElementById('invite-account')?.value || '';
        const file = document.getElementById('invite-screenshot')?.files?.[0];
        try {
            if (!file) throw new Error('请上传关注点赞截图');
            const screenshotData = await compressScreenshot(file);
            await claimInvite(platform, account, screenshotData);
            sessionStorage.setItem('invite_submitted', getInviteToken() || '');
            showToast('已提交，审核通过后计入邀请');
            const claimEl = document.getElementById('invite-claim');
            if (claimEl) claimEl.hidden = true;
            void syncInviteUI();
        } catch (error) {
            showToast(error.message || '提交失败');
        }
    });
    window.addEventListener('entitlement-change', () => syncThemeUI(getThemeById(STATE.themeId)));
    window.addEventListener('entitlement-locked', (event) => {
        showToast(`${event.detail.feature}尚未解锁，可在设置里兑换或申请社交版`, 3200);
        toggleSettings(true);
    });
    document.getElementById('redeem-btn')?.addEventListener('click', async () => {
        const input = document.getElementById('redeem-code');
        try {
            await redeemCode(input.value);
            input.value = '';
            showToast('兑换成功，权益已更新');
        } catch (error) {
            showToast(error.message || '兑换失败');
        }
    });
    const bindCopy = (btnId, inputId, label) => {
        document.getElementById(btnId)?.addEventListener('click', async () => {
            const input = document.getElementById(inputId);
            if (!input?.value) return;
            try {
                await navigator.clipboard.writeText(input.value);
                showToast(`${label}已复制`);
            } catch {
                input.select();
                showToast(`已选中${label}，长按复制`);
            }
        });
    };
    bindCopy('copy-user-id-btn', 'current-user-id', '用户 ID');
    bindCopy('copy-recovery-btn', 'current-recovery-code', '恢复码');
    document.getElementById('restore-btn')?.addEventListener('click', async () => {
        try {
            await restoreUser(document.getElementById('restore-user-id')?.value, document.getElementById('restore-code')?.value);
            showToast('权益已恢复');
        } catch (error) {
            showToast(error.message || '恢复失败');
        }
    });
    const socialGuides = {
        douyin: {
            img: 'assets/guide-douyin.jpg',
            alt: '抖音指定账号与作品示意',
            text: '抖音：关注 VING（VING16112），打开作品《我做了棵手势圣诞树》点赞并收藏，截图上传。',
            placeholder: '填写你的抖音号',
        },
        xiaohongshu: {
            img: 'assets/guide-xiaohongshu.jpg',
            alt: '小红书指定账号与笔记示意',
            text: '小红书：关注 Tibo不bo（天大CS），打开笔记《我做了棵手势圣诞树》点赞并收藏，截图上传。',
            placeholder: '填写你的小红书号',
        },
    };
    const syncSocialGuide = () => {
        const platform = document.getElementById('social-platform')?.value || 'douyin';
        const guide = socialGuides[platform] || socialGuides.douyin;
        const img = document.getElementById('social-guide-img');
        if (img) { img.src = guide.img; img.alt = guide.alt; }
        const text = document.getElementById('social-guide-text');
        if (text) text.textContent = guide.text;
        const account = document.getElementById('social-account');
        if (account) account.placeholder = guide.placeholder;
    };
    document.getElementById('social-platform')?.addEventListener('change', syncSocialGuide);
    syncSocialGuide();

    document.getElementById('social-apply-btn')?.addEventListener('click', async () => {
        const platform = document.getElementById('social-platform')?.value;
        const kind = document.getElementById('social-kind')?.value || 'follow';
        const account = document.getElementById('social-account')?.value;
        const file = document.getElementById('social-screenshot')?.files?.[0];
        try {
            if (!file) throw new Error('请上传截图');
            const screenshotData = await compressScreenshot(file);
            await applySocial(platform, account, screenshotData, kind);
            showToast(kind === 'like_collect' ? '已提交，审核通过后发 5 次无水印纪念图码' : '已提交社交版申请，审核通过后会发码');
        } catch (error) {
            showToast(error.message || '申请失败');
        }
    });
}

async function compressScreenshot(file) {
    const bitmap = await createImageBitmap(file);
    const scale = Math.min(1, 900 / Math.max(bitmap.width, bitmap.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(bitmap.width * scale));
    canvas.height = Math.max(1, Math.round(bitmap.height * scale));
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height);
    bitmap.close?.();
    return canvas.toDataURL('image/jpeg', 0.72);
}

export function syncGreetingUI(text) {
    if (titleEl) titleEl.textContent = text || '圣诞快乐';
    if (greetingInput && greetingInput.value !== text) {
        greetingInput.value = text || '圣诞快乐';
    }
}

export function syncModeUI(mode) {
    if (focusBarEl) {
        focusBarEl.hidden = mode !== 'FOCUS';
    }
    if (heartBtn) {
        heartBtn.classList.toggle('active', mode === 'HEART');
    }
}

export function syncMusicUI(musicState) {
    if (!musicBtn) return;
    musicBtn.classList.toggle('active', Boolean(musicState.playing));
    musicBtn.textContent = musicState.playing ? '音乐暂停' : '八音盒';
}

export function syncMicUI(active) {
    if (!micBtn) return;
    micBtn.classList.toggle('active', active);
    micBtn.textContent = active ? '关闭麦克风吹雪' : '开启麦克风吹雪';
}

export function syncSettingsUI() {
    if (greetingInput) greetingInput.value = STATE.greeting;
    if (watermarkCheck) watermarkCheck.checked = STATE.showWatermark;
    if (twoHandsCheck) twoHandsCheck.checked = STATE.twoHandsEnabled;
    if (countdownCheck) countdownCheck.checked = STATE.countdownVisible;
    if (partyCheck) partyCheck.checked = STATE.partyMode;
}

/* ---------- 提示与许愿签 ---------- */

export function showToast(text, duration = 2400) {
    if (!toastEl || !text) return;
    toastEl.textContent = text;
    toastEl.classList.add('visible');
    clearTimeout(toastTimer);
    toastTimer = setTimeout(() => {
        toastEl.classList.remove('visible');
    }, duration);
}

export function showWishCard(text) {
    if (!wishCardEl || !text) return;
    wishCardEl.textContent = text;
    wishCardEl.hidden = false;
    wishCardEl.classList.add('visible');
    clearTimeout(wishTimer);
    wishTimer = setTimeout(() => {
        wishCardEl.classList.remove('visible');
        setTimeout(() => {
            if (!wishCardEl.classList.contains('visible')) {
                wishCardEl.hidden = true;
            }
        }, 350);
    }, 4500);
}

export function noteTreeInteraction() {
    if (isDemoMode() || !settingsEl.hidden || !onboardingEl.hidden || document.getElementById('memorial-dialog').open) return;
    document.body.classList.add('tree-interacting');
    clearTimeout(interactionTimer);
    interactionTimer = setTimeout(restoreTreeControls, 1200);
}

function restoreTreeControls() {
    if (STATE.userControllingCamera) {
        interactionTimer = setTimeout(restoreTreeControls, 1200);
        return;
    }
    document.body.classList.remove('tree-interacting');
}

/* ---------- 保存图片 ---------- */

async function onSave(e) {
    const btn = e.currentTarget;
    const name = btn.querySelector('.memorial-entry-name');
    const label = name.textContent;
    btn.disabled = true;
    name.textContent = '正在生成…';

    try {
        const ok = await saveImage();
        name.textContent = ok ? '已保存' : '保存失败';
        showToast(ok ? '当前画面已保存' : '保存被浏览器拦截，请允许下载或弹出窗口');
    } catch (err) {
        console.error('[tree] 保存纪念图失败', err);
        name.textContent = '保存失败';
    }

    setTimeout(() => {
        name.textContent = label;
        btn.disabled = false;
    }, 1600);
}

/* ---------- 快捷键 ---------- */

function onKeyDown(e) {
    if (document.querySelector('dialog[open]')) return;
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLTextAreaElement) return;
    if (e.metaKey || e.ctrlKey || e.altKey) return;
    if (isDemoMode()) return;

    if (e.key === 'Escape') {
        if (settingsEl && !settingsEl.hidden) {
            toggleSettings(false);
        } else if (onboardingEl && !onboardingEl.hidden) {
            toggleOnboarding(false);
        } else if (STATE.mode === 'FOCUS' || STATE.mode === 'HEART') {
            uiActions.setMode?.('TREE');
        }
        return;
    }

    if (e.key === ' ') {
        if (e.target instanceof HTMLButtonElement || e.target instanceof HTMLAnchorElement) return;
        e.preventDefault();
        noteTreeInteraction();
        uiActions.setMode?.(STATE.mode === 'TREE' ? 'SCATTER' : 'TREE');
        return;
    }

    if (e.key >= '1' && e.key <= '9') {
        noteTreeInteraction();
        const theme = THEMES[Number(e.key) - 1];
        if (theme) uiActions.selectTheme?.(theme.id);
        return;
    }
    if (e.key === '0' && THEMES[9]) {
        noteTreeInteraction();
        uiActions.selectTheme?.(THEMES[9].id);
        return;
    }

    if (e.key === 'ArrowRight' && STATE.mode === 'FOCUS') {
        noteTreeInteraction();
        uiActions.stepFocus?.(1);
        return;
    }
    if (e.key === 'ArrowLeft' && STATE.mode === 'FOCUS') {
        noteTreeInteraction();
        uiActions.stepFocus?.(-1);
        return;
    }

    const key = e.key.toLowerCase();
    if (['t', 's', 'f'].includes(key)) noteTreeInteraction();
    switch (key) {
        case 'h':
            document.body.classList.toggle('ui-hidden-all');
            break;
        case 'd':
            document.body.classList.toggle('debug-visible');
            break;
        case 't':
            uiActions.setMode?.('TREE');
            break;
        case 's':
            uiActions.setMode?.('SCATTER');
            break;
        case 'f':
            uiActions.focusNextOrRandom?.();
            break;
        case 'l':
            uiActions.toggleHeartMode?.();
            break;
        case 'w':
            uiActions.triggerFireworks?.();
            break;
        case 'm':
            uiActions.toggleMusic?.();
            break;
        case 'p':
            STATE.partyMode = !STATE.partyMode;
            syncSettingsUI();
            showToast(STATE.partyMode ? '灯光节拍律动已开启' : '已切换为柔和呼吸光效');
            break;
        case 'c':
            setCountdownVisible(!STATE.countdownVisible);
            break;
    }
}

export function setStatus(text) {
    if (statusEl) statusEl.textContent = text;
}

export function setDebug(text) {
    if (debugEl) debugEl.textContent = text;
}

export function hideLoader() {
    const loader = document.getElementById('loader');
    if (!loader) return;
    loader.style.opacity = '0';
    setTimeout(() => loader.remove(), 800);
}

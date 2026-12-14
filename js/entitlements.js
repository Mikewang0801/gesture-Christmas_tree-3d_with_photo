const DEVICE_KEY = 'starwish-tree:device-id';
const USER_KEY = 'starwish-tree:user';
const INVITE_KEY = 'starwish-tree:invite-token';
const BACKEND_CACHE_KEY = 'starwish-tree:last-backend-entitlement';
// 官方站永远不因接口异常进入自部署全开放；异常时只用上次权益缓存或免费层。
const OFFICIAL_HOSTS = new Set(['tree.xiaodou.cloud']);
const ALL_STYLES = ['pink-stardust', 'midnight-gold', 'aurora-ice', 'cyber-neon', 'galaxy-dream', 'sakura-snow', 'warm-forest', 'candy-land', 'jade-porcelain', 'obsidian-rose'];
const ALL_GESTURES = ['fist', 'open', 'pinch', 'peace', 'thumbs', 'index', 'ok', 'heart', 'clap', 'scale'];

let entitlement = {
    tier: 'free',
    styles: ['aurora-ice'],
    gestures: ['fist', 'open', 'pinch'],
    photo_exports_left: 0,
    poster_credits: 0,
    video_credits: 0,
    watermark: true,
};
let selfHosted = false;
let onChange = null;
let lastLockedAt = 0;

export function getDeviceId() {
    let id = localStorage.getItem(DEVICE_KEY);
    if (!id) {
        id = `dev_${crypto.randomUUID().replaceAll('-', '')}`;
        localStorage.setItem(DEVICE_KEY, id);
    }
    return id;
}

export function getEntitlement() {
    return entitlement;
}

export function isSelfHosted() {
    return selfHosted;
}

function isBackendEntitlement(data) {
    return Boolean(data && typeof data === 'object'
        && ['free', 'social', 'full', 'bundle'].includes(data.tier)
        && Array.isArray(data.styles) && data.styles.every((item) => typeof item === 'string')
        && Array.isArray(data.gestures) && data.gestures.every((item) => typeof item === 'string')
        && ['photo_exports_left', 'poster_credits', 'video_credits'].every((key) => Number.isFinite(data[key]))
        && typeof data.watermark === 'boolean');
}

function cachedBackendEntitlement() {
    try {
        const data = JSON.parse(localStorage.getItem(BACKEND_CACHE_KEY) || 'null');
        return isBackendEntitlement(data) ? data : null;
    } catch {
        return null;
    }
}

function cacheBackendEntitlement() {
    if (!selfHosted && isBackendEntitlement(entitlement)) {
        localStorage.setItem(BACKEND_CACHE_KEY, JSON.stringify(entitlement));
    }
}

function useBackendFallback() {
    selfHosted = false;
    entitlement = cachedBackendEntitlement() || {
        tier: 'free', styles: ['aurora-ice'], gestures: ['fist', 'open', 'pinch'],
        photo_exports_left: 0, poster_credits: 0, video_credits: 0, watermark: true,
    };
}

function handleMissingBackend() {
    // 本源站曾经成功返回过权益后端、或是官方站时，404/非 JSON 也按临时故障处理，
    // 不把故障误判成自行部署。只有从未见过后端的非官方静态部署才完全开放。
    if (OFFICIAL_HOSTS.has(location.hostname) || cachedBackendEntitlement()) {
        useBackendFallback();
        return;
    }
    selfHosted = true;
    entitlement = {
        tier: 'self-hosted', styles: [...ALL_STYLES], gestures: [...ALL_GESTURES],
        photo_exports_left: null, poster_credits: null, video_credits: null, watermark: false,
    };
}

export function getUserInfo() {
    try {
        return JSON.parse(localStorage.getItem(USER_KEY) || '{}');
    } catch {
        return {};
    }
}

function saveUserInfo(data) {
    const current = getUserInfo();
    const next = {
        user_id: data.user_id || data.entitlement?.user_id || current.user_id,
        recovery_code: data.recovery_code || current.recovery_code,
    };
    if (next.user_id) localStorage.setItem(USER_KEY, JSON.stringify(next));
}

export function canTheme(themeId) {
    return entitlement.styles.includes(themeId);
}

export function canGesture(name) {
    return entitlement.gestures.includes(name);
}

export function unlockedThemes(themes) {
    return themes.filter((theme) => canTheme(theme.id));
}

export function showLocked(feature = '这个功能') {
    const now = performance.now();
    if (now - lastLockedAt < 1600) return;
    lastLockedAt = now;
    window.dispatchEvent(new CustomEvent('entitlement-locked', { detail: { feature } }));
}

export async function initEntitlements(changeHandler) {
    onChange = changeHandler;
    captureInviteToken();
    await refreshEntitlement();
    if (!selfHosted) void refreshTierCounts();
}

export function captureInviteToken() {
    const token = new URLSearchParams(location.search).get('invite');
    if (token) localStorage.setItem(INVITE_KEY, token.trim().toUpperCase());
    return getInviteToken();
}

export function getInviteToken() {
    return localStorage.getItem(INVITE_KEY) || '';
}

export async function getInviteInfo() {
    const res = await fetch(`/api/invite?device_id=${encodeURIComponent(getDeviceId())}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '邀请信息读取失败');
    return data;
}

export async function claimInvite(platform, account, screenshotData) {
    const res = await fetch('/api/invite-claim', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), token: getInviteToken(), platform, account: account.trim(), screenshot_data: screenshotData }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '提交失败');
    return data;
}

export async function refreshTierCounts() {
    const nodes = document.querySelectorAll('[data-tier-count]');
    if (!nodes.length) return;
    try {
        const res = await fetch('/api/stats', { cache: 'no-store' });
        if (!res.ok) throw new Error('stats failed');
        const data = await res.json();
        nodes.forEach((node) => {
            const tier = node.dataset.tierCount;
            const users = data.users?.[tier] ?? 0;
            const devices = data.devices?.[tier] ?? 0;
            node.textContent = `用户 ${users} 人 · 设备 ${devices} 台`;
        });
    } catch {
        nodes.forEach((node) => { node.textContent = ''; });
    }
}

export async function refreshEntitlement() {
    try {
        const res = await fetch(`/api/entitlement?device_id=${encodeURIComponent(getDeviceId())}`, { cache: 'no-store' });
        if (res.ok) {
            const data = await res.json().catch(() => null);
            if (isBackendEntitlement(data)) {
                selfHosted = false;
                entitlement = data;
                cacheBackendEntitlement();
            } else {
                // 静态托管的 SPA 回退常以 200 返回 HTML；非预期 JSON 表示没有权益后端。
                handleMissingBackend();
            }
        } else if ([404, 405, 410].includes(res.status)) {
            handleMissingBackend();
        } else {
            // 5xx、限流、鉴权等都可能是线上临时故障，绝不因此全开放。
            useBackendFallback();
        }
    } catch {
        // 网络错误同样按临时故障处理：用上次权益缓存，没有缓存则保持免费层。
        useBackendFallback();
    }
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return entitlement;
}

export async function redeemCode(code) {
    const res = await fetch('/api/redeem', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), code: code.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '兑换失败');
    entitlement = data.entitlement;
    saveUserInfo(data);
    cacheBackendEntitlement();
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export async function restoreUser(userId, recoveryCode) {
    const res = await fetch('/api/restore', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), user_id: userId.trim(), recovery_code: recoveryCode.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '恢复失败');
    entitlement = data.entitlement;
    saveUserInfo({ ...data, recovery_code: recoveryCode.trim().toUpperCase() });
    cacheBackendEntitlement();
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export async function applySocial(platform, account, screenshotData, kind = 'follow') {
    const res = await fetch('/api/social-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), platform, account: account.trim(), screenshot_data: screenshotData, kind }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '申请失败');
    return data;
}

export async function createOrder(product) {
    const res = await fetch('/api/order', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), product }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '创建订单失败');
    entitlement = data.entitlement;
    saveUserInfo(data);
    cacheBackendEntitlement();
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export async function submitOrderProof(orderId, screenshotData) {
    const res = await fetch('/api/order-proof', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), order_id: orderId, screenshot_data: screenshotData }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '提交失败');
    return data;
}

export async function getOrderStatus(orderId) {
    const res = await fetch(`/api/order-status?device_id=${encodeURIComponent(getDeviceId())}&order_id=${encodeURIComponent(orderId)}`, { cache: 'no-store' });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '查询失败');
    entitlement = data.entitlement;
    saveUserInfo(data.entitlement);
    cacheBackendEntitlement();
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export async function consumeExport(type) {
    if (selfHosted) return { ok: true, watermark: false, entitlement };
    const res = await fetch('/api/consume', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), type }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
        showLocked(type === 'photo' ? '纪念照片导出' : type === 'poster' ? '纪念海报' : '回忆短片');
        throw new Error(data.error || '次数不足');
    }
    entitlement = data.entitlement;
    cacheBackendEntitlement();
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export function tierLabel(tier = entitlement.tier) {
    return { free: '免费版', social: '社交版', full: '全解锁', bundle: '全解锁', 'self-hosted': '自行部署版' }[tier] || tier;
}

export { ALL_GESTURES, ALL_STYLES };

const DEVICE_KEY = 'starwish-tree:device-id';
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
    await refreshEntitlement();
}

export async function refreshEntitlement() {
    try {
        const res = await fetch(`/api/entitlement?device_id=${encodeURIComponent(getDeviceId())}`, { cache: 'no-store' });
        if (!res.ok) throw new Error('entitlement failed');
        entitlement = await res.json();
    } catch {
        entitlement = { ...entitlement, tier: 'free' };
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
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export async function applySocial(platform, account) {
    const res = await fetch('/api/social-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ device_id: getDeviceId(), platform, account: account.trim() }),
    });
    const data = await res.json().catch(() => ({}));
    if (!res.ok) throw new Error(data.error || '申请失败');
    return data;
}

export async function consumeExport(type) {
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
    onChange?.(entitlement);
    window.dispatchEvent(new CustomEvent('entitlement-change', { detail: entitlement }));
    return data;
}

export function tierLabel(tier = entitlement.tier) {
    return { free: '免费版', social: '社交版', full: '全解锁', bundle: '纪念全家桶' }[tier] || tier;
}

export { ALL_GESTURES };

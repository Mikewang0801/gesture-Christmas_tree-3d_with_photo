/**
 * 演示模式（?demo=1）：自动隐藏 UI 并按节奏展示聚树、烟花、星云、照片聚焦、爱心彩蛋与自动切换风格。
 */
import { STATE } from './config.js';

const SEQUENCE = [
    { mode: 'TREE', hold: 4.5 },
    { mode: 'TREE', hold: 2.8, action: 'firework' },
    { mode: 'SCATTER', hold: 4.2 },
    { mode: 'FOCUS', hold: 3.5 },
    { mode: 'HEART', hold: 4.2, afterAction: 'nextTheme' },
];

let active = false;
let step = 0;
let elapsed = 0;

export function isDemoMode() {
    return active;
}

export function initDemo(hooks = {}) {
    active = new URLSearchParams(location.search).get('demo') === '1';
    if (!active) return false;

    document.body.classList.add('ui-hidden-all');
    STATE.mode = SEQUENCE[0].mode;
    onEnter(SEQUENCE[0], hooks);

    console.info('[tree] 演示模式：自动轮播形态与风格，UI 已隐藏。去掉 ?demo=1 即可恢复控制。');
    return true;
}

export function updateDemo(dt, hooks = {}) {
    if (!active) return;

    elapsed += dt;
    const current = SEQUENCE[step];
    if (elapsed < current.hold) return;

    elapsed = 0;
    if (current.afterAction === 'nextTheme') {
        hooks.nextTheme?.();
    }

    step = (step + 1) % SEQUENCE.length;
    const next = SEQUENCE[step];
    STATE.mode = next.mode;
    onEnter(next, hooks);
}

function onEnter(item, hooks) {
    STATE.focusTarget = item.mode === 'FOCUS' ? (hooks.pickFocusTarget?.() || null) : null;
    if (item.action === 'firework') {
        hooks.spawnFirework?.();
    }
}

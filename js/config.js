/**
 * 全局配置与运行时状态。
 * 想调效果、粒子规模、手势灵敏度基本只改这一个文件即可。
 */

export const CONFIG = {
    colors: {
        bg: 0x030308,
        fog: 0x030308,
        champagneGold: 0xffd966,
        deepGreen: 0x03180a,
        accentRed: 0x990000,
    },

    /**
     * 粒子数量按设备能力分档。
     * 实体装饰物 + 金尘走 InstancedMesh，细密星尘走自定义 Shader Points，
     * 两者共同保证手机和桌面都能高帧率运行。
     */
    quality: {
        high:   { count: 1400, dustCount: 1600, snowCount: 900, stardustCount: 12000, pixelRatio: 2 },
        medium: { count: 900,  dustCount: 1000, snowCount: 550, stardustCount: 7000,  pixelRatio: 1.5 },
        low:    { count: 550,  dustCount: 600,  snowCount: 350, stardustCount: 3800,  pixelRatio: 1 },
    },

    particles: {
        // count / dustCount / snowCount / stardustCount 由 applyQuality() 在启动时填入
        treeHeight: 24,
        treeRadius: 8,
    },

    render: {
        // pixelRatio 由 applyQuality() 填入
    },

    camera: {
        z: 50,
        minDistance: 15,
        maxDistance: 120,
    },

    photos: {
        maxCount: 50,            // 相册累计导入上限
        visibleCount: 12,        // 每批挂在树上的相框数
        rotateSeconds: 20,
        posterCount: 10,
        clipCount: 8,
        loops: 3,                // 照片沿树身螺旋绕几圈
        placeholderCount: 5,     // 一张照片都加载不到时挂几张占位图
    },

    preload: {
        /**
         * 把照片放进 ./images/，再建一个 images/manifest.json 列出文件名即可自动加载。
         * 参考 images/manifest.example.json。没有这个文件就静默跳过 —— 不会产生 404 刷屏。
         */
        manifest: './images/manifest.json',

        // 没有任何本地照片时的兜底示例图（来自 Unsplash）
        fallbackImages: [
            'https://images.unsplash.com/photo-1543589077-47d81606c1bf?q=80&w=600',
            'https://images.unsplash.com/photo-1576919228236-a097c32a5cd4?q=80&w=600',
            'https://images.unsplash.com/photo-1512389142860-9c449e58a543?q=80&w=600',
        ],
    },

    gestures: {
        fistExtensionRatio: 1.5,   // 低于此值判定为握拳
        openExtensionRatio: 1.7,   // 高于此值判定为张开
        pinchRatio: 0.35,          // 低于此值判定为捏合
        minHandSize: 0.02,         // 手太小（太远）时忽略，避免抖动
        holdMs: 340,               // 离散触发手势需要保持的稳定时长
        cooldownMs: 1600,          // 两次触发之间的冷却时长
        heartTipDist: 0.14,        // 双手比心时指尖最大距离
        clapCloseDist: 0.11,       // 双手击掌闭合距离阈值
        clapOpenDist: 0.24,        // 双手击掌前的预备张开距离
    },
};

/** 运行时状态，模块之间共享读写。 */
export const STATE = {
    mode: 'TREE',                  // TREE | SCATTER | FOCUS | HEART
    themeId: 'aurora-ice',
    greeting: '圣诞快乐',
    showWatermark: true,
    partyMode: false,
    twoHandsEnabled: true,
    focusTarget: null,
    hand: { detected: false, x: 0, y: 0 },
    rotation: { x: 0, y: 0 },
    scaleFactor: 1.0,
    targetScaleFactor: 1.0,
    windBurst: 0,
    audioEnergy: 0,
    pointer3D: { active: false, x: 0, y: 0, z: 0 },
    countdownVisible: false,
    userControllingCamera: false,  // 鼠标拖拽期间暂停自转
};

/**
 * 按设备能力挑一档画质，并把结果写回 CONFIG.particles。
 * 想强制某一档可以加 URL 参数：?quality=high|medium|low
 */
export function applyQuality() {
    const forced = new URLSearchParams(location.search).get('quality');
    const valid = forced !== null && Object.prototype.hasOwnProperty.call(CONFIG.quality, forced);
    const tier = valid ? forced : detectTier();

    const { count, dustCount, snowCount, stardustCount, pixelRatio } = CONFIG.quality[tier];
    Object.assign(CONFIG.particles, { count, dustCount, snowCount, stardustCount });
    Object.assign(CONFIG.render, { pixelRatio });
    CONFIG.activeQuality = tier;

    if (tier === 'low') {
        STATE.twoHandsEnabled = false;
    }

    return tier;
}

function detectTier() {
    const isTouch = window.matchMedia?.('(pointer: coarse)').matches;
    const cores = navigator.hardwareConcurrency || 4;
    const narrow = Math.min(window.innerWidth, window.innerHeight) < 500;

    if (isTouch && (narrow || cores <= 4)) return 'low';
    if (isTouch || cores <= 4) return 'medium';
    return 'high';
}

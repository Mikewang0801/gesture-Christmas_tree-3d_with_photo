/**
 * 10 套圣诞树风格配置与 3D 轮廓粒子算法。
 *
 * 每套风格独立定义：
 * - 夜空与雾效色彩、Bloom 辉光、三向灯光
 * - 星尘轮廓形态（分层波浪裙摆 / 经典锥体 / 极光丝带 / 双螺旋 / 宇宙星环 / 森林串灯）
 * - 树顶装饰造型（五角星 / 爱心 / 雪花 / 棱镜 / 新月）
 * - 飘落物形态（落星 / 冬雪 / 樱花瓣 / 上升萤火 / 电子光雨）
 * - 实心装饰物显隐比例（纯星尘风格会将方块/球缩至 0）
 */
import * as THREE from 'three';

export const DEFAULT_THEME_ID = 'aurora-ice';

export const THEMES = [
    {
        id: 'pink-stardust',
        name: '粉白星尘',
        shortTag: '抖音参考同款',
        defaultGreeting: '圣诞快乐',
        swatches: ['#fff6fb', '#f9bddb', '#e595c1', '#ffe2c2'],
        bg: 0x030308,
        fog: 0x030308,
        fogDensity: 0.011,
        cssAccent: '#f6b8d6',
        cssGlow: 'rgba(246, 184, 214, 0.45)',
        cssTitleTop: '#fff8fc',
        cssTitleBottom: '#f6b8d6',
        bloom: { threshold: 0.58, strength: 0.52, radius: 0.45 },
        lights: { ambient: 0xffeff7, inner: 0xffb3d9, spotA: 0xffd1e8, spotB: 0x99aaff, fill: 0xffeef6 },
        frameColor: 0xf3c5da,
        shape: 'layered',
        topper: 'star',
        topperColor: 0xfff3fb,
        topperEmissive: 0xf7a8d0,
        stardustOpacity: 1.0,
        stardustSizeScale: 1.0,
        ornamentVisibility: 0,
        ornamentPalette: { box: 0xf4b6d2, gold: 0xffe0ee, sphere: 0xffffff, red: 0xe978ac },
        halo: { enabled: true, color: 0xf7bfd9, innerR: 6.5, outerR: 16.5, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'sparkle', color: 0xffd9eb, size: 0.44, speedScale: 0.65, rise: false, opacity: 0.86 },
        fireworkColors: [0xfff0f7, 0xf9b4d4, 0xffd599, 0xdcb8ff],
        paletteColors: [0xfff6fb, 0xfac8e0, 0xf29ec8, 0xffe3c8, 0xffffff],
    },
    {
        id: 'midnight-gold',
        name: '午夜鎏金',
        shortTag: '经典奢华',
        defaultGreeting: '圣诞快乐',
        swatches: ['#ffd966', '#d4af37', '#990000', '#0b4a22'],
        bg: 0x050d1a,
        fog: 0x050d1a,
        fogDensity: 0.015,
        cssAccent: '#d4af37',
        cssGlow: 'rgba(212, 175, 55, 0.5)',
        cssTitleTop: '#ffffff',
        cssTitleBottom: '#eebb66',
        bloom: { threshold: 0.65, strength: 0.5, radius: 0.4 },
        lights: { ambient: 0xffffff, inner: 0xffaa00, spotA: 0xffcc66, spotB: 0x6688ff, fill: 0xffeebb },
        frameColor: 0xffd966,
        shape: 'classic',
        topper: 'star',
        topperColor: 0xffdd88,
        topperEmissive: 0xffaa00,
        stardustOpacity: 0.46,
        stardustSizeScale: 0.88,
        ornamentVisibility: 1.0,
        ornamentPalette: { box: 0x03180a, gold: 0xffd966, sphere: 0xffd966, red: 0x990000 },
        halo: { enabled: false, color: 0xffd966, innerR: 6.0, outerR: 14.0, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'snow', color: 0xffffff, size: 0.4, speedScale: 1.0, rise: false, opacity: 0.8 },
        fireworkColors: [0xffd966, 0xfff3c4, 0xff5555, 0x88ccff],
        paletteColors: [0xffd966, 0xffeebb, 0xf4c44e, 0xffffff],
    },
    {
        id: 'aurora-ice',
        name: '极光礼物夜',
        shortTag: '雪山极光与圣诞礼盒',
        winterNight: true,
        defaultGreeting: '冬日星愿',
        swatches: ['#e8fbff', '#7ce8ff', '#58f2c8', '#a6b8ff'],
        bg: 0x040e1c,
        fog: 0x040e1c,
        fogDensity: 0.013,
        cssAccent: '#e6d5b3',
        cssGlow: 'rgba(125, 215, 209, 0.52)',
        cssTitleTop: '#fff4dd',
        cssTitleBottom: '#e6cc9a',
        bloom: { threshold: 0.56, strength: 0.55, radius: 0.46 },
        lights: { ambient: 0xdff8ff, inner: 0x58f2c8, spotA: 0x7ce8ff, spotB: 0x8f9bff, fill: 0xcff7ff },
        frameColor: 0xf1d6a5,
        shape: 'ribbon',
        topper: 'star',
        topperColor: 0xfff0c7,
        topperEmissive: 0xecc77f,
        stardustOpacity: 0.95,
        stardustSizeScale: 1.04,
        ornamentVisibility: 0.3,
        ornamentPalette: { box: 0x1b4d6e, gold: 0xaef6ff, sphere: 0x76f7d4, red: 0xa2b6ff },
        halo: { enabled: false, color: 0x6ef0ff, innerR: 6.8, outerR: 16.0, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'snow', color: 0xdaf8ff, size: 0.44, speedScale: 0.88, rise: false, opacity: 0.88 },
        fireworkColors: [0x7ce8ff, 0x58f2c8, 0xb8bfff, 0xffffff],
        paletteColors: [0xe8fbff, 0x7ce8ff, 0x58f2c8, 0xa6b8ff, 0xffffff],
    },
    {
        id: 'cyber-neon',
        name: '赛博霓虹',
        shortTag: '全息脉冲',
        defaultGreeting: '赛博圣诞',
        swatches: ['#00f5ff', '#ff2bd6', '#8c52ff', '#d9ffff'],
        bg: 0x050311,
        fog: 0x050311,
        fogDensity: 0.012,
        cssAccent: '#3bf4ff',
        cssGlow: 'rgba(59, 244, 255, 0.5)',
        cssTitleTop: '#b8fcff',
        cssTitleBottom: '#ff66e0',
        bloom: { threshold: 0.52, strength: 0.6, radius: 0.46 },
        lights: { ambient: 0xd6f6ff, inner: 0xff2bd6, spotA: 0x00f5ff, spotB: 0x8c52ff, fill: 0xb8f4ff },
        frameColor: 0x3bf4ff,
        shape: 'doubleHelix',
        topper: 'diamond',
        topperColor: 0x99f8ff,
        topperEmissive: 0x00e8ff,
        stardustOpacity: 1.0,
        stardustSizeScale: 1.05,
        ornamentVisibility: 0,
        ornamentPalette: { box: 0x140d33, gold: 0x00f5ff, sphere: 0xff2bd6, red: 0x8c52ff },
        halo: { enabled: true, color: 0x00f0ff, innerR: 6.2, outerR: 16.2, tiltX: 0, tiltZ: 0 },
        scanWave: true,
        falling: { type: 'rain', color: 0x6af6ff, size: 0.38, speedScale: 1.55, rise: false, opacity: 0.85 },
        fireworkColors: [0x00f5ff, 0xff2bd6, 0x8c52ff, 0xffffff],
        paletteColors: [0x00f5ff, 0xff2bd6, 0x8c52ff, 0xd9ffff, 0x60f8ff],
    },
    {
        id: 'galaxy-dream',
        name: '星河幻梦',
        shortTag: '宇宙星环',
        defaultGreeting: '星河常伴',
        swatches: ['#d6b3ff', '#9163ff', '#ffd580', '#ffffff'],
        bg: 0x060514,
        fog: 0x060514,
        fogDensity: 0.011,
        cssAccent: '#cba6ff',
        cssGlow: 'rgba(203, 166, 255, 0.48)',
        cssTitleTop: '#f6ecff',
        cssTitleBottom: '#ffd580',
        bloom: { threshold: 0.56, strength: 0.56, radius: 0.48 },
        lights: { ambient: 0xefe5ff, inner: 0x9c72ff, spotA: 0xffd580, spotB: 0x7a5cff, fill: 0xe6dbff },
        frameColor: 0xd2b3ff,
        shape: 'galaxy',
        topper: 'moon',
        topperColor: 0xffe9b5,
        topperEmissive: 0xd4a4ff,
        stardustOpacity: 1.0,
        stardustSizeScale: 1.0,
        ornamentVisibility: 0.15,
        ornamentPalette: { box: 0x24174d, gold: 0xffd580, sphere: 0xd6b3ff, red: 0x9163ff },
        halo: { enabled: true, color: 0xc299ff, innerR: 8.8, outerR: 15.6, tiltX: 0.36, tiltZ: -0.22 },
        scanWave: false,
        falling: { type: 'sparkle', color: 0xe5ccff, size: 0.42, speedScale: 0.58, rise: false, opacity: 0.88 },
        fireworkColors: [0xd6b3ff, 0xffd580, 0x9163ff, 0xffffff],
        paletteColors: [0xd6b3ff, 0x9163ff, 0xffd580, 0xffffff, 0xb8c4ff],
    },
    {
        id: 'sakura-snow',
        name: '樱雪绯红',
        shortTag: '甜美告白',
        defaultGreeting: '岁岁平安',
        swatches: ['#ffd1e3', '#ff85b3', '#fff2f7', '#ffdf9e'],
        bg: 0x10060d,
        fog: 0x10060d,
        fogDensity: 0.012,
        cssAccent: '#ff9ec2',
        cssGlow: 'rgba(255, 158, 194, 0.46)',
        cssTitleTop: '#fff5f9',
        cssTitleBottom: '#ff96be',
        bloom: { threshold: 0.58, strength: 0.5, radius: 0.46 },
        lights: { ambient: 0xffeef4, inner: 0xff80ab, spotA: 0xffc2d6, spotB: 0xffb3c6, fill: 0xfff0f5 },
        frameColor: 0xffb6d1,
        shape: 'layered',
        topper: 'heart',
        topperColor: 0xffc2d9,
        topperEmissive: 0xff6e9f,
        stardustOpacity: 0.98,
        stardustSizeScale: 1.0,
        ornamentVisibility: 0.18,
        ornamentPalette: { box: 0x5c1836, gold: 0xffdf9e, sphere: 0xffa8c8, red: 0xff5e93 },
        halo: { enabled: true, color: 0xff9ec2, innerR: 6.5, outerR: 16.0, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'petal', color: 0xffc6dc, size: 0.54, speedScale: 0.72, rise: false, opacity: 0.9 },
        fireworkColors: [0xff9ec2, 0xffe2ee, 0xffdf9e, 0xff6e9f],
        paletteColors: [0xffd1e3, 0xff85b3, 0xfff2f7, 0xffdf9e, 0xffaac9],
    },
    {
        id: 'warm-forest',
        name: '森野暖冬',
        shortTag: '童话松林',
        defaultGreeting: '温暖圣诞夜',
        swatches: ['#2b8a4e', '#1a5c32', '#ffcf6e', '#e84545'],
        bg: 0x060d0a,
        fog: 0x060d0a,
        fogDensity: 0.014,
        cssAccent: '#f7c96a',
        cssGlow: 'rgba(247, 201, 106, 0.45)',
        cssTitleTop: '#fff9eb',
        cssTitleBottom: '#f3be5a',
        bloom: { threshold: 0.60, strength: 0.5, radius: 0.44 },
        lights: { ambient: 0xf4fff5, inner: 0xffc04d, spotA: 0xffe099, spotB: 0x3fa86b, fill: 0xfff3d9 },
        frameColor: 0xf3c56b,
        shape: 'forestLights',
        topper: 'star',
        topperColor: 0xffe399,
        topperEmissive: 0xffb733,
        stardustOpacity: 0.90,
        stardustSizeScale: 0.98,
        ornamentVisibility: 0.62,
        ornamentPalette: { box: 0x164d29, gold: 0xffcf6e, sphere: 0xffcf6e, red: 0xc92a2a },
        halo: { enabled: true, color: 0xffcf6e, innerR: 6.5, outerR: 14.8, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'firefly', color: 0xffe082, size: 0.46, speedScale: 0.45, rise: true, opacity: 0.9 },
        fireworkColors: [0xffcf6e, 0x52c47d, 0xff5959, 0xfff3d1],
        paletteColors: [0x2b8a4e, 0x39a964, 0xffcf6e, 0xffe8a3, 0xff5959],
    },
    {
        id: 'candy-land',
        name: '糖果奇境',
        shortTag: '马卡龙乐园',
        defaultGreeting: '甜蜜圣诞',
        swatches: ['#ff8fb8', '#7ce8d5', '#ffe57f', '#89c4ff'],
        bg: 0x0c0818,
        fog: 0x0c0818,
        fogDensity: 0.012,
        cssAccent: '#ff9ec4',
        cssGlow: 'rgba(124, 232, 213, 0.45)',
        cssTitleTop: '#fff6fb',
        cssTitleBottom: '#87e8d8',
        bloom: { threshold: 0.58, strength: 0.48, radius: 0.44 },
        lights: { ambient: 0xfff5fa, inner: 0xff9ec4, spotA: 0xffe57f, spotB: 0x7ce8d5, fill: 0xfff0f6 },
        frameColor: 0xffa8cc,
        shape: 'ribbon',
        topper: 'star',
        topperColor: 0xffe999,
        topperEmissive: 0xff94bd,
        stardustOpacity: 0.86,
        stardustSizeScale: 0.98,
        ornamentVisibility: 0.72,
        ornamentPalette: { box: 0x52c4b4, gold: 0xffe57f, sphere: 0x89c4ff, red: 0xff7aa8 },
        halo: { enabled: true, color: 0x9cefe0, innerR: 6.8, outerR: 15.5, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'sparkle', color: 0xfff0b3, size: 0.42, speedScale: 0.8, rise: false, opacity: 0.88 },
        fireworkColors: [0xff8fb8, 0x7ce8d5, 0xffe57f, 0x89c4ff],
        paletteColors: [0xff8fb8, 0x7ce8d5, 0xffe57f, 0x89c4ff, 0xffffff],
    },
    {
        id: 'jade-porcelain',
        name: '翡翠青瓷',
        shortTag: '东方雅韵',
        defaultGreeting: '嘉节清欢',
        swatches: ['#79e0c7', '#2fa393', '#f5d487', '#e3fff8'],
        bg: 0x040e10,
        fog: 0x040e10,
        fogDensity: 0.012,
        cssAccent: '#79e0c7',
        cssGlow: 'rgba(121, 224, 199, 0.46)',
        cssTitleTop: '#ebfff9',
        cssTitleBottom: '#f5d487',
        bloom: { threshold: 0.58, strength: 0.5, radius: 0.45 },
        lights: { ambient: 0xe6fff9, inner: 0x4bc7b0, spotA: 0xf5d487, spotB: 0x2fa393, fill: 0xdffcf4 },
        frameColor: 0x8be3ce,
        shape: 'layered',
        topper: 'diamond',
        topperColor: 0xb5fff0,
        topperEmissive: 0x4cd1b8,
        stardustOpacity: 0.95,
        stardustSizeScale: 1.0,
        ornamentVisibility: 0.22,
        ornamentPalette: { box: 0x165e56, gold: 0xf5d487, sphere: 0x79e0c7, red: 0xd9a74a },
        halo: { enabled: true, color: 0x79e0c7, innerR: 6.5, outerR: 15.8, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'sparkle', color: 0xffe7a8, size: 0.38, speedScale: 0.62, rise: false, opacity: 0.86 },
        fireworkColors: [0x79e0c7, 0xf5d487, 0xe3fff8, 0x2fa393],
        paletteColors: [0x79e0c7, 0x3ec2ad, 0xf5d487, 0xe3fff8, 0xa8f5e2],
    },
    {
        id: 'obsidian-rose',
        name: '黑金玫瑰',
        shortTag: '暗调电影',
        defaultGreeting: '星火璀璨',
        swatches: ['#ff4d6d', '#ffb703', '#ffd6a5', '#9e1b32'],
        bg: 0x090406,
        fog: 0x090406,
        fogDensity: 0.012,
        cssAccent: '#ff6b86',
        cssGlow: 'rgba(255, 77, 109, 0.48)',
        cssTitleTop: '#ffe6cc',
        cssTitleBottom: '#ff4d6d',
        bloom: { threshold: 0.55, strength: 0.56, radius: 0.46 },
        lights: { ambient: 0xffe8ed, inner: 0xff4d6d, spotA: 0xffb703, spotB: 0x9e1b32, fill: 0xffd6cc },
        frameColor: 0xffb978,
        shape: 'doubleHelix',
        topper: 'heart',
        topperColor: 0xff8da1,
        topperEmissive: 0xff3b5c,
        stardustOpacity: 0.98,
        stardustSizeScale: 1.02,
        ornamentVisibility: 0.24,
        ornamentPalette: { box: 0x450b18, gold: 0xffb703, sphere: 0xffd6a5, red: 0xd92647 },
        halo: { enabled: true, color: 0xff5c7a, innerR: 6.6, outerR: 15.8, tiltX: 0, tiltZ: 0 },
        scanWave: false,
        falling: { type: 'firefly', color: 0xff9f68, size: 0.42, speedScale: 0.52, rise: true, opacity: 0.88 },
        fireworkColors: [0xff4d6d, 0xffb703, 0xffd6a5, 0xffffff],
        paletteColors: [0xff4d6d, 0xffb703, 0xffd6a5, 0xd62849, 0xfff0e0],
    },
];

export function getThemeById(id) {
    return THEMES.find((t) => t.id === id) || THEMES[0];
}

export function getThemeIndex(id) {
    const idx = THEMES.findIndex((t) => t.id === id);
    return idx >= 0 ? idx : 0;
}

/** 确定性伪随机 [0, 1)，保证同一点索引在不同风格之间过渡平稳。 */
function hash01(i, salt) {
    const x = Math.sin(i * 12.9898 + salt * 78.233) * 43758.5453;
    return x - Math.floor(x);
}

const _tmpColor = new THREE.Color();

/**
 * 按风格生成第 i 颗星尘粒子在「树形状态」的目标位置、颜色、尺寸倍率和角色标记。
 * role: 0=树体细尘，1=高亮丝带/波浪边缘，2=地面银河光环/土星环
 */
export function computeTreePoint(theme, i, total, treeH, treeR, outPos, outColor) {
    const r1 = hash01(i, 1.3);
    const r2 = hash01(i, 7.1);
    const r3 = hash01(i, 19.7);
    const r4 = hash01(i, 31.4);

    const palette = theme.paletteColors;
    const pickColor = (idx, brightBoost = 1.0) => {
        _tmpColor.setHex(palette[idx % palette.length]).multiplyScalar(brightBoost);
        outColor.copy(_tmpColor);
    };

    const halo = theme.halo;
    const halfH = treeH * 0.5;

    // 1. 地面银河光环 / 土星环（占约 20%~24% 粒子）
    if (halo?.enabled) {
        const ringRatio = theme.shape === 'galaxy' ? 0.24 : 0.22;
        if (r1 < ringRatio) {
            const u = r2;
            const ringBand = Math.pow(r3, 0.72);
            const radius = halo.innerR + ringBand * (halo.outerR - halo.innerR);
            const wave = Math.sin(u * Math.PI * 10 + ringBand * 6) * 0.35;
            const angle = u * Math.PI * 2;
            let x = Math.cos(angle) * (radius + wave);
            let z = Math.sin(angle) * (radius + wave);
            let y = -halfH - 0.5 + (r4 - 0.5) * 0.48;

            if (theme.shape === 'galaxy') {
                // 土星环挂在树腰并带倾角
                y = (r4 - 0.5) * 0.4;
                const tiltX = halo.tiltX || 0.35;
                const tiltZ = halo.tiltZ || -0.2;
                const y1 = y * Math.cos(tiltX) - z * Math.sin(tiltX);
                const z1 = y * Math.sin(tiltX) + z * Math.cos(tiltX);
                const x2 = x * Math.cos(tiltZ) - y1 * Math.sin(tiltZ);
                const y2 = x * Math.sin(tiltZ) + y1 * Math.cos(tiltZ);
                x = x2;
                y = y2 - 1.0;
                z = z1;
            }

            outPos.set(x, y, z);
            _tmpColor.setHex(halo.color).lerp(new THREE.Color(0xffffff), r4 * 0.35);
            outColor.copy(_tmpColor);
            return { sizeMult: 0.72 + r4 * 0.85, role: 2 };
        }
    }

    // 2. 分层波浪裙摆（抖音 uiii° 粉白星尘 / 樱雪 / 翡翠青瓷）
    if (theme.shape === 'layered') {
        const tiers = 7;
        const u = Math.pow((i % Math.max(1, Math.floor(total * 0.78))) / Math.max(1, total * 0.78), 0.86);
        const tierPos = (1 - u) * tiers;
        const tierIdx = Math.min(tiers - 1, Math.floor(tierPos));
        const local = tierPos - tierIdx; // 0 在本层顶，1 在本层裙摆底

        const yNorm = 1 - (tierIdx + local * 0.94) / tiers; // 0 树底 -> 1 树顶
        const y = yNorm * treeH - halfH;

        const envelope = Math.pow(1 - yNorm, 0.85);
        const skirtFlare = 0.58 + 0.5 * Math.pow(local, 0.75);
        const outerEdge = r2 > 0.32;
        const radialFill = outerEdge ? (0.86 + r3 * 0.2) : (0.28 + r3 * 0.62);
        const spiral = yNorm * Math.PI * 16 + r4 * Math.PI * 2;
        const waveRip = 1 + 0.12 * Math.sin(spiral * 3 + local * 4);
        const r = Math.max(0.25, treeR * 1.12 * envelope * skirtFlare * radialFill * waveRip);

        outPos.set(Math.cos(spiral) * r, y, Math.sin(spiral) * r);

        const isBrightEdge = local > 0.78 || r2 > 0.78;
        pickColor(i + (isBrightEdge ? 0 : 1), isBrightEdge ? 1.18 : 0.9);
        return { sizeMult: isBrightEdge ? 1.25 + r4 * 0.75 : 0.65 + r4 * 0.65, role: isBrightEdge ? 1 : 0 };
    }

    // 3. 双螺旋全息（赛博霓虹 / 黑金玫瑰）
    if (theme.shape === 'doubleHelix') {
        const t = Math.pow(r1, 0.82); // 0 底部 -> 1 顶端
        const y = t * treeH - halfH;
        const coneR = Math.max(0.3, treeR * 1.05 * (1 - t));
        const isRibbon = r2 < 0.68;
        let angle;
        let r;
        let bright = 1.0;

        if (isRibbon) {
            const strand = i % 2;
            angle = t * Math.PI * 11 + strand * Math.PI + (r3 - 0.5) * 0.36;
            r = coneR * (0.9 + (r4 - 0.5) * 0.14);
            bright = 1.22;
            pickColor(strand, bright);
        } else {
            angle = r3 * Math.PI * 2;
            r = coneR * (0.4 + r4 * 0.55);
            pickColor(2 + (i % 3), 0.82);
        }

        outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        return { sizeMult: isRibbon ? 1.15 + r4 * 0.7 : 0.65 + r4 * 0.5, role: isRibbon ? 1 : 0 };
    }

    // 4. 宽幅螺旋丝带（冰晶极光 / 糖果奇境）
    if (theme.shape === 'ribbon') {
        const t = Math.pow(r1, 0.8);
        const y = t * treeH - halfH;
        const coneR = Math.max(0.35, treeR * 1.06 * (1 - t));
        const isRibbon = r2 < 0.6;
        if (isRibbon) {
            const ribbonIdx = i % 3;
            const angle = t * Math.PI * 10 + (ribbonIdx * Math.PI * 2) / 3 + (r3 - 0.5) * 0.45;
            const r = coneR * (0.94 + (r4 - 0.5) * 0.12);
            outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
            pickColor(ribbonIdx, 1.16);
            return { sizeMult: 1.1 + r4 * 0.65, role: 1 };
        }
        const angle = r3 * Math.PI * 2 + t * 8;
        const r = coneR * (0.35 + r4 * 0.58);
        outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        pickColor(i, 0.86);
        return { sizeMult: 0.7 + r4 * 0.5, role: 0 };
    }

    // 5. 星系旋臂树（星河幻梦）
    if (theme.shape === 'galaxy') {
        const t = Math.pow(r1, 0.82);
        const y = t * treeH - halfH;
        const coneR = Math.max(0.35, treeR * 1.1 * (1 - t));
        const arm = i % 3;
        const angle = t * Math.PI * 12 + (arm * Math.PI * 2) / 3 + (r2 - 0.5) * 0.75;
        const r = coneR * (0.55 + r3 * 0.5);
        outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        const isStar = r4 > 0.78;
        pickColor(isStar ? 2 : arm, isStar ? 1.24 : 0.95);
        return { sizeMult: isStar ? 1.35 + r2 * 0.8 : 0.72 + r2 * 0.55, role: isStar ? 1 : 0 };
    }

    // 6. 松林暖灯（森野暖冬）
    if (theme.shape === 'forestLights') {
        const t = Math.pow(r1, 0.78);
        const y = t * treeH - halfH;
        const coneR = Math.max(0.35, treeR * 1.05 * (1 - t));
        // 32% 是暖黄灯串与红果，68% 是层叠松针
        if (r2 < 0.32) {
            const strand = i % 2;
            const angle = t * Math.PI * 11 + strand * Math.PI + (r3 - 0.5) * 0.2;
            const r = coneR * 1.02;
            outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
            const isRedBerry = r4 > 0.82;
            _tmpColor.setHex(isRedBerry ? 0xff4d4d : 0xffd56b).multiplyScalar(1.25);
            outColor.copy(_tmpColor);
            return { sizeMult: 1.45 + r3 * 0.65, role: 1 };
        }
        const tierWave = 0.82 + 0.22 * Math.sin(t * Math.PI * 14);
        const angle = r3 * Math.PI * 2;
        const r = coneR * tierWave * (0.42 + r4 * 0.6);
        outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
        pickColor(i % 2, 0.92);
        return { sizeMult: 0.78 + r4 * 0.55, role: 0 };
    }

    // 7. 经典锥体金尘（午夜鎏金）
    const t = Math.pow(r1, 0.8);
    const y = t * treeH - halfH;
    const rMax = Math.max(treeR * (1.0 - t), 0.5);
    const angle = t * 50 * Math.PI + r2 * Math.PI;
    const r = rMax * (0.8 + r3 * 0.45);
    outPos.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    pickColor(i, 1.05);
    return { sizeMult: 0.8 + r4 * 0.65, role: r4 > 0.7 ? 1 : 0 };
}

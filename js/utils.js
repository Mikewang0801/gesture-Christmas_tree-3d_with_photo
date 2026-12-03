import * as THREE from 'three';

/**
 * 帧率无关的阻尼系数。
 * 用 1 - e^(-k·dt) 保证 60Hz 和 144Hz 下的动画手感一致。
 */
export function damp(k, dt) {
    return 1 - Math.exp(-k * dt);
}

/**
 * 在 3D 跳动爱心体积内采样一个点（供星尘引擎与装饰粒子共享）。
 * 使用经典心形参数方程并补齐 Z 轴立体厚度，使中心对齐 (0, 2, 0)。
 */
export function sampleHeartPoint(u, v, depthRand = 0.5, out = new THREE.Vector3()) {
    const t = u * Math.PI * 2;
    const hx = 16 * Math.pow(Math.sin(t), 3);
    const hy =
        13 * Math.cos(t) -
        5 * Math.cos(2 * t) -
        2 * Math.cos(3 * t) -
        Math.cos(4 * t);

    // 中心与外缘柔和填充，避免爱心正中留空
    const fill = 0.16 + 0.84 * Math.sqrt(Math.max(0, Math.min(1, v)));
    const thickness = Math.sqrt(Math.max(0.06, 1 - fill * fill * 0.65));
    const hz = (depthRand - 0.5) * 10.5 * thickness;

    const scale = 0.62;
    return out.set(hx * fill * scale, hy * fill * scale + 2.2, hz);
}

/** 生成拐杖糖的红白斜条纹贴图。 */
export function createCaneTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 128;
    canvas.height = 128;
    const ctx = canvas.getContext('2d');

    ctx.fillStyle = '#ffffff';
    ctx.fillRect(0, 0, 128, 128);
    ctx.fillStyle = '#880000';
    ctx.beginPath();
    for (let i = -128; i < 256; i += 32) {
        ctx.moveTo(i, 0);
        ctx.lineTo(i + 32, 128);
        ctx.lineTo(i + 16, 128);
        ctx.lineTo(i - 16, 0);
    }
    ctx.fill();

    const texture = new THREE.CanvasTexture(canvas);
    texture.wrapS = THREE.RepeatWrapping;
    texture.wrapT = THREE.RepeatWrapping;
    texture.repeat.set(3, 3);
    return texture;
}

/** 生成一个软边圆点，用作雪花贴图。 */
export function createSnowflakeTexture() {
    const canvas = document.createElement('canvas');
    canvas.width = 64;
    canvas.height = 64;
    const ctx = canvas.getContext('2d');

    const gradient = ctx.createRadialGradient(32, 32, 0, 32, 32, 32);
    gradient.addColorStop(0, 'rgba(255,255,255,1)');
    gradient.addColorStop(0.42, 'rgba(255,255,255,0.68)');
    gradient.addColorStop(1, 'rgba(255,255,255,0)');
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, 64, 64);

    return new THREE.CanvasTexture(canvas);
}

/** 生成带细腻十字星芒的高光星尘贴图（用于落星、流星与星轨）。 */
export function createSparkleTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    const radial = ctx.createRadialGradient(c, c, 0, c, c, c);
    radial.addColorStop(0, 'rgba(255, 255, 255, 1)');
    radial.addColorStop(0.18, 'rgba(255, 255, 255, 0.85)');
    radial.addColorStop(0.45, 'rgba(255, 255, 255, 0.2)');
    radial.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = radial;
    ctx.fillRect(0, 0, size, size);

    // 十字细星芒
    ctx.save();
    ctx.translate(c, c);
    for (let i = 0; i < 2; i++) {
        const g = ctx.createLinearGradient(-c, 0, c, 0);
        g.addColorStop(0, 'rgba(255,255,255,0)');
        g.addColorStop(0.5, 'rgba(255,255,255,0.85)');
        g.addColorStop(1, 'rgba(255,255,255,0)');
        ctx.fillStyle = g;
        ctx.fillRect(-c * 0.9, -1.2, c * 1.8, 2.4);
        ctx.rotate(Math.PI / 2);
    }
    ctx.restore();

    return new THREE.CanvasTexture(canvas);
}

/** 生成樱花花瓣柔边贴图。 */
export function createPetalTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    ctx.translate(size / 2, size / 2);
    ctx.rotate(-0.3);
    const grad = ctx.createRadialGradient(0, 0, 2, 0, 0, 26);
    grad.addColorStop(0, 'rgba(255, 255, 255, 0.98)');
    grad.addColorStop(0.65, 'rgba(255, 232, 242, 0.78)');
    grad.addColorStop(1, 'rgba(255, 220, 235, 0)');

    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.moveTo(0, -24);
    ctx.bezierCurveTo(18, -16, 20, 12, 0, 24);
    ctx.bezierCurveTo(-20, 12, -18, -16, 0, -24);
    ctx.fill();

    return new THREE.CanvasTexture(canvas);
}

/** 生成纯净柔和径向晕光圆，用于顶星光环与烟花核心。 */
export function createGlowDiscTexture() {
    const size = 64;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');
    const c = size / 2;

    const grad = ctx.createRadialGradient(c, c, 0, c, c, c * 0.94);
    grad.addColorStop(0, 'rgba(255, 255, 255, 1)');
    grad.addColorStop(0.18, 'rgba(255, 255, 255, 0.55)');
    grad.addColorStop(0.38, 'rgba(255, 255, 255, 0.18)');
    grad.addColorStop(0.62, 'rgba(255, 255, 255, 0.04)');
    grad.addColorStop(0.85, 'rgba(255, 255, 255, 0.005)');
    grad.addColorStop(1, 'rgba(255, 255, 255, 0)');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, size, size);

    return new THREE.CanvasTexture(canvas);
}

/**
 * 生成一张简体中文占位「照片」。
 * 离线、无本地照片、或示例外链失效时兜底，保证树上始终挂着精致的拍立得回忆卡。
 */
export function createPlaceholderTexture(index, accentHex = '#f6b8d6') {
    const size = 256;
    const canvas = document.createElement('canvas');
    canvas.width = size;
    canvas.height = size;
    const ctx = canvas.getContext('2d');

    const hue = (index * 47 + 310) % 360;
    const gradient = ctx.createLinearGradient(0, 0, size, size);
    gradient.addColorStop(0, `hsl(${hue}, 42%, 22%)`);
    gradient.addColorStop(1, `hsl(${(hue + 38) % 360}, 48%, 11%)`);
    ctx.fillStyle = gradient;
    ctx.fillRect(0, 0, size, size);

    // 细框线
    ctx.strokeStyle = accentHex;
    ctx.globalAlpha = 0.45;
    ctx.lineWidth = 2;
    ctx.strokeRect(12, 12, size - 24, size - 24);
    ctx.globalAlpha = 1;

    // 中心六角雪花
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 5;
    ctx.lineCap = 'round';
    ctx.save();
    ctx.translate(size / 2, size / 2 - 12);
    for (let i = 0; i < 6; i++) {
        ctx.rotate(Math.PI / 3);
        ctx.beginPath();
        ctx.moveTo(0, 0);
        ctx.lineTo(0, -58);
        ctx.moveTo(0, -36);
        ctx.lineTo(-16, -50);
        ctx.moveTo(0, -36);
        ctx.lineTo(16, -50);
        ctx.stroke();
    }
    ctx.restore();

    ctx.fillStyle = 'rgba(255, 245, 240, 0.9)';
    ctx.font = '500 18px "PingFang SC", "Microsoft YaHei", "Noto Sans SC", sans-serif';
    ctx.textAlign = 'center';
    ctx.fillText('点击上传你的照片', size / 2, size - 28);

    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

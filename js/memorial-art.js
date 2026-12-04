import { Color, Vector3 } from 'three';
import { CONFIG } from './config.js';
import { computeTreePoint } from './themes.js';

const SERIF = '"Noto Serif SC", "Songti SC", "Microsoft YaHei", serif';
const SANS = '"PingFang SC", "Microsoft YaHei", system-ui, sans-serif';
const WIDTH = 720;
const TREE_TILT = 0.18;
const TILT_SIN = Math.sin(TREE_TILT);
const TILT_COS = Math.cos(TREE_TILT);
const memorialTrees = new WeakMap();

export const CLIP_DURATION = 15;
export const POSTER_SIZES = { phone: [1080, 1920], print: [2480, 3508] };

function prepare(canvas) {
    const ctx = canvas.getContext('2d');
    const scale = canvas.width / WIDTH;
    ctx.setTransform(scale, 0, 0, scale, 0, 0);
    return ctx;
}

function label(ctx, text, y, size, color, family = SANS, maxWidth = 610) {
    ctx.font = `${family === SERIF ? 600 : 400} ${size}px ${family}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(text, WIDTH / 2, y, maxWidth);
}

function drawFullWatermark(ctx, height, theme) {
    ctx.save();
    ctx.translate(WIDTH / 2, height / 2);
    ctx.rotate(-0.32);
    ctx.font = `600 34px ${SANS}`;
    ctx.textAlign = 'center';
    ctx.textBaseline = 'middle';
    ctx.fillStyle = theme.cssTitleTop;
    ctx.globalAlpha = 0.22;
    for (let y = -height; y <= height; y += 150) {
        const offset = ((y / 150) % 2) * 150;
        for (let x = -720; x <= 720; x += 300) {
            ctx.fillText('星愿圣诞树', x + offset, y);
        }
    }
    ctx.restore();
}

function drawBackground(ctx, height, theme, time = 0) {
    const glow = ctx.createRadialGradient(360, height * 0.39, 30, 360, height * 0.42, height * 0.72);
    glow.addColorStop(0, theme.cssGlow);
    glow.addColorStop(1, '#070810');
    ctx.fillStyle = `#${theme.bg.toString(16).padStart(6, '0')}`;
    ctx.fillRect(0, 0, WIDTH, height);
    ctx.fillStyle = glow;
    ctx.globalAlpha = 0.5;
    ctx.fillRect(0, 0, WIDTH, height);
    ctx.fillStyle = theme.cssTitleTop;
    for (let i = 0; i < 104; i++) {
        const x = (i * 193.43) % WIDTH;
        const y = (i * 157.37 + time * (5 + i % 7)) % height;
        ctx.globalAlpha = 0.08 + (i % 7) * 0.045;
        ctx.fillRect(x, y, i % 9 === 0 ? 2.5 : 1.25, i % 9 === 0 ? 2.5 : 1.25);
    }
    ctx.globalAlpha = 1;
}

function treeForTheme(theme) {
    if (memorialTrees.has(theme)) return memorialTrees.get(theme);

    const { treeHeight, treeRadius } = CONFIG.particles;
    const topperY = (treeHeight / 2 + 1.35) * TILT_COS;
    const tree = { points: [], topperY, top: topperY + 1.9, bottom: 0, width: 0 };
    const point = new Vector3();
    const color = new Color();
    const count = 2800;
    for (let i = 0; i < count; i++) {
        const { role, sizeMult } = computeTreePoint(theme, i, count, treeHeight, treeRadius, point, color);
        const { x, y, z } = point;
        const radius = Math.hypot(x, z);
        const projectedY = y * TILT_COS;
        tree.width = Math.max(tree.width, radius * 2);
        tree.top = Math.max(tree.top, projectedY + radius * TILT_SIN);
        tree.bottom = Math.min(tree.bottom, projectedY - radius * TILT_SIN);
        tree.points.push({ x, z, y: projectedY, role, size: sizeMult, color: `#${color.getHexString()}` });
    }
    memorialTrees.set(theme, tree);
    return tree;
}

function drawTopper(ctx, x, y, radius, theme) {
    ctx.save();
    ctx.translate(x, y);
    ctx.shadowColor = theme.cssAccent;
    ctx.shadowBlur = radius * 0.65;
    ctx.fillStyle = ctx.strokeStyle = new Color(theme.topperColor).getStyle();
    ctx.scale(radius, radius);
    ctx.beginPath();
    switch (theme.topper) {
        case 'snowflake':
            ctx.lineWidth = 0.105;
            ctx.lineCap = 'round';
            for (let arm = 0; arm < 6; arm++) {
                ctx.moveTo(0, 0);
                ctx.lineTo(0, -1);
                ctx.moveTo(-0.22, -0.75);
                ctx.lineTo(0, -0.54);
                ctx.lineTo(0.22, -0.75);
                ctx.rotate(Math.PI / 3);
            }
            ctx.stroke();
            ctx.restore();
            return;
        case 'heart':
            ctx.moveTo(0, 0.95);
            ctx.bezierCurveTo(-1.85, -0.25, -0.65, -1.5, 0, -0.42);
            ctx.bezierCurveTo(0.65, -1.5, 1.85, -0.25, 0, 0.95);
            break;
        case 'diamond':
            ctx.moveTo(0, -1);
            ctx.lineTo(0.74, 0);
            ctx.lineTo(0, 1);
            ctx.lineTo(-0.74, 0);
            break;
        case 'moon':
            ctx.moveTo(0.57, -0.82);
            ctx.bezierCurveTo(-1.36, -1.54, -1.66, 1.25, 0.27, 0.99);
            ctx.bezierCurveTo(0.72, 0.9, 0.94, 0.62, 1, 0.27);
            ctx.bezierCurveTo(-0.01, 0.91, -0.77, -0.3, 0.57, -0.82);
            break;
        default:
            for (let point = 0; point < 10; point++) {
                const angle = Math.PI * (point * 0.2 - 0.5);
                const tip = point % 2 === 0 ? 1 : 0.44;
                ctx.lineTo(tip * Math.cos(angle), tip * Math.sin(angle));
            }
    }
    ctx.closePath();
    ctx.fill();
    ctx.restore();
}

function drawTree(ctx, top, height, theme, time = 0) {
    const tree = treeForTheme(theme);
    const modelHeight = tree.top - tree.bottom;
    const scale = Math.min(596 / (tree.width + 0.5), height / modelHeight);
    const start = top + (height - modelHeight * scale) / 2 + tree.top * scale;
    const sin = Math.sin(time * 0.47 + 0.28);
    const cos = Math.cos(time * 0.47 + 0.28);
    const size = Math.max(1.8, scale * 0.15);
    for (const point of tree.points) {
        const depth = point.z * cos - point.x * sin;
        const x = WIDTH / 2 + (point.x * cos + point.z * sin) * scale;
        const y = start - (point.y - depth * TILT_SIN) * scale;
        const dotSize = point.size * size;
        ctx.fillStyle = point.color;
        ctx.globalAlpha = point.role === 0 ? 0.72 : 0.94;
        ctx.fillRect(x - dotSize / 2, y - dotSize / 2, dotSize, dotSize);
    }
    ctx.globalAlpha = 1;
    drawTopper(ctx, WIDTH / 2, start - tree.topperY * scale, 1.56 * scale, theme);
}

function drawPhoto(ctx, image, x, y, width, height, padding, theme) {
    ctx.fillStyle = theme.cssTitleTop;
    ctx.fillRect(x, y, width, height);
    ctx.fillStyle = '#14131f';
    ctx.fillRect(x + padding, y + padding, width - 2 * padding, height - 2 * padding);
    const scale = Math.min((width - 2 * padding) / image.width, (height - 2 * padding) / image.height);
    const imageWidth = image.width * scale;
    const imageHeight = image.height * scale;
    ctx.drawImage(image, x + (width - imageWidth) / 2, y + (height - imageHeight) / 2, imageWidth, imageHeight);
}

function drawWish(ctx, wish, y, color) {
    ctx.font = `400 23px ${SANS}`;
    const lines = [];
    let current = '';
    for (const char of wish) {
        if (char === '\n' || ctx.measureText(current + char).width > 575) {
            lines.push(current);
            current = '';
        }
        if (char !== '\n') current += char;
    }
    lines.push(current);
    if (lines.length > 3) lines[2] = `${lines[2].slice(0, -1)}…`;
    lines.slice(0, 3).forEach((line, i) => label(ctx, line, y + i * 29, 23, color));
}

export function drawPoster(canvas, { name, date, wish, photos, theme, watermark }) {
    const ctx = prepare(canvas);
    const height = canvas.height * WIDTH / canvas.width;
    drawBackground(ctx, height, theme);
    ctx.strokeStyle = theme.cssTitleTop;
    ctx.globalAlpha = 0.36;
    ctx.lineWidth = 1.8;
    ctx.strokeRect(24, 24, WIDTH - 48, height - 48);
    ctx.globalAlpha = 1;
    const title = name ? `${name} 的冬日回忆` : '冬日回忆';
    label(ctx, title, height * 0.105, 54, theme.cssTitleTop, SERIF);
    label(ctx, date.replaceAll('-', ' · '), height * 0.157, 25, theme.cssTitleTop);
    drawTree(ctx, height * 0.197, height * (photos.length ? 0.254 : 0.60), theme);

    if (photos.length) {
        const columns = photos.length < 5 ? Math.min(2, photos.length) : 3;
        const rows = Math.ceil(photos.length / columns);
        const gap = 12;
        const cardWidth = Math.min(444, (600 - gap * (columns - 1)) / columns);
        const cardHeight = (height * 0.357 - gap * (rows - 1)) / rows;
        photos.forEach((image, i) => {
            const row = Math.floor(i / columns);
            const count = Math.min(columns, photos.length - row * columns);
            const rowWidth = cardWidth * count + gap * (count - 1);
            const x = (WIDTH - rowWidth) / 2 + (i % columns) * (cardWidth + gap);
            const y = height * 0.466 + row * (cardHeight + gap);
            drawPhoto(ctx, image, x, y, cardWidth, cardHeight, 6, theme);
        });
    }

    drawWish(ctx, wish, height * 0.867, theme.cssTitleTop);
    if (watermark) drawFullWatermark(ctx, height, theme);
}

const INTRO_END = 1.4;
const FINALE_START = 11.4;

function drawFireworks(ctx, time, theme) {
    const bursts = [[0.24, 0.31, 0.12], [0.77, 0.26, 0.55], [0.64, 0.45, 1.2], [0.31, 0.21, 1.7]];
    bursts.forEach(([x, y, delay], i) => {
        const age = time - delay;
        if (age < 0 || age > 1.8) return;
        ctx.fillStyle = theme.swatches[i % theme.swatches.length];
        for (let j = 0; j < 45; j++) {
            const angle = j * 2.39996;
            const radius = (48 + j % 13 * 8) * (1 - Math.exp(-2.3 * age));
            ctx.globalAlpha = (1 - age / 1.8) * (0.65 + (j % 3) * 0.16);
            const size = (3 + j % 4) * (1 - age * 0.25);
            ctx.fillRect(x * WIDTH + Math.cos(angle) * radius, y * 1280 + Math.sin(angle) * radius + age * age * 18, size, size);
        }
    });
    ctx.globalAlpha = 1;
}

function photoAnchor(index, count, time) {
    const step = (index + 1) / (count + 1);
    return {
        x: WIDTH / 2 + Math.cos(index * 2.39996 + time * 0.65) * (30 + step * 164),
        y: 320 + step * 510,
    };
}

export function drawClip(canvas, { name, date, wish, photos, theme, watermark }, time) {
    const ctx = prepare(canvas);
    const height = 1280;
    drawBackground(ctx, height, theme, time);
    drawTree(ctx, 247, 660, theme, time);
    const slot = (FINALE_START - INTRO_END) / photos.length;
    const active = time >= INTRO_END && time < FINALE_START ? Math.floor((time - INTRO_END) / slot) : -1;

    photos.forEach((image, i) => {
        if (i === active) return;
        const { x, y } = photoAnchor(i, photos.length, time);
        drawPhoto(ctx, image, x - 26, y - 24, 52, 48, 2, theme);
    });

    const image = photos[active];
    if (image) {
        const phase = (time - INTRO_END - active * slot) / slot;
        const motion = Math.max(0, Math.min(1, phase / 0.26, (1 - phase) / 0.24));
        const ease = motion * motion * (3 - 2 * motion);
        const anchor = photoAnchor(active, photos.length, time);
        const x = anchor.x + (WIDTH / 2 - anchor.x) * ease;
        const y = anchor.y + (height * 0.48 - anchor.y) * ease;
        const width = 52 + 542 * ease;
        const aspect = Math.min(1.13, Math.max(0.56, image.height / image.width));
        const cardHeight = 48 + (594 * aspect - 48) * ease;
        drawPhoto(ctx, image, x - width / 2, y - cardHeight / 2, width, cardHeight, 2 + 9 * ease, theme);
    }

    label(ctx, name ? `${name} 的冬日回忆` : '冬日回忆', 120, 56, theme.cssTitleTop, SERIF);
    label(ctx, date.replaceAll('-', ' · '), 177, 22, theme.cssAccent);
    if (time >= FINALE_START) {
        drawFireworks(ctx, time - FINALE_START, theme);
        drawWish(ctx, wish, 1060, theme.cssTitleTop);
    }
    if (watermark) drawFullWatermark(ctx, height, theme);
}

/**
 * 一键导出高清纪念海报：叠加当前中文祝福标题、主题渐变光晕与可选中文署名水印。
 */
import { STATE } from './config.js';
import { composer, renderer } from './scene.js';
import { getThemeById } from './themes.js';
import { consumeExport } from './entitlements.js';

/**
 * @returns {Promise<boolean>} 是否成功触发下载/打开
 */
export async function saveImage() {
    const grant = await consumeExport('photo');
    STATE.showWatermark = grant.watermark;
    const gl = renderer.domElement;
    const theme = getThemeById(STATE.themeId);

    // WebGL 默认合成后清空绘制缓冲，必须在同一帧重绘后立即读像素
    composer.render();

    const canvas = document.createElement('canvas');
    canvas.width = gl.width;
    canvas.height = gl.height;
    const ctx = canvas.getContext('2d');

    ctx.drawImage(gl, 0, 0);
    drawPosterOverlay(ctx, canvas.width, canvas.height, theme);

    const blob = await new Promise((resolve) => canvas.toBlob(resolve, 'image/png'));
    if (!blob) return false;

    const url = URL.createObjectURL(blob);
    const stamp = new Date().toISOString().slice(0, 19).replace(/[:T]/g, '-');
    const filename = `圣诞树纪念图-${theme.name}-${stamp}.png`;

    const opened = isIOS() ? window.open(url, '_blank') : clickDownload(url, filename);
    setTimeout(() => URL.revokeObjectURL(url), 10000);

    return Boolean(opened);
}

function clickDownload(url, filename) {
    const link = document.createElement('a');
    link.download = filename;
    link.href = url;
    link.click();
    return true;
}

function isIOS() {
    const ua = navigator.userAgent;
    return /iPad|iPhone|iPod/.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
}

function drawPosterOverlay(ctx, width, height, theme) {
    const scale = width / 1600;
    const titleText = (STATE.greeting || '圣诞快乐').trim() || '圣诞快乐';

    ctx.textAlign = 'center';
    ctx.shadowColor = theme.cssGlow || 'rgba(246, 184, 214, 0.5)';
    ctx.shadowBlur = 36 * scale;

    const size = Math.round(54 * scale);
    ctx.font = `600 ${size}px "Noto Serif SC", "Songti SC", "STSong", "PingFang SC", "Microsoft YaHei", serif`;

    const topY = 56 * scale;
    const gradient = ctx.createLinearGradient(0, topY, 0, topY + size);
    gradient.addColorStop(0, theme.cssTitleTop || '#ffffff');
    gradient.addColorStop(1, theme.cssTitleBottom || '#f6b8d6');
    ctx.fillStyle = gradient;
    ctx.fillText(titleText, width / 2, topY + size);

    if (STATE.showWatermark) {
        ctx.save();
        ctx.shadowBlur = 0;
        ctx.translate(width / 2, height / 2);
        ctx.rotate(-0.32);
        ctx.font = `600 ${Math.round(44 * scale)}px "PingFang SC", "Microsoft YaHei", sans-serif`;
        ctx.fillStyle = theme.cssTitleTop || '#ffffff';
        ctx.globalAlpha = 0.22;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        for (let y = -height; y <= height; y += 190 * scale) {
            const offset = ((y / (190 * scale)) % 2) * 190 * scale;
            for (let x = -width; x <= width; x += 380 * scale) {
                ctx.fillText('星愿圣诞树', x + offset, y);
            }
        }
        ctx.restore();
    }
}

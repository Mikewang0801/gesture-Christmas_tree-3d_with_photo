import { CONFIG, STATE } from './config.js';
import { getMemorialPhotos, loadMemorialPhotos } from './photos.js';
import { drawPoster, drawClip, POSTER_SIZES } from './memorial-art.js';
import { canRecordClip, playClip, recordClip } from './memorial-video.js';
import { getThemeById } from './themes.js';
import { consumeExport, getEntitlement } from './entitlements.js';

export function initMemorial() {
    const dialog = document.getElementById('memorial-dialog');
    const title = document.getElementById('memorial-title');
    const canvas = document.getElementById('memorial-canvas');
    const fields = document.getElementById('memorial-fields');
    const name = document.getElementById('memorial-name');
    const date = document.getElementById('memorial-date');
    const wish = document.getElementById('memorial-wish');
    const size = document.getElementById('memorial-size');
    const sizeRow = document.getElementById('memorial-size-row');
    const status = document.getElementById('memorial-status');
    const progress = document.getElementById('memorial-progress');
    const playButton = document.getElementById('memorial-play');
    const exportButton = document.getElementById('memorial-export');
    const download = document.getElementById('memorial-download');
    let mode = 'poster';
    let downloadUrl;
    let draft = 0;
    let playing;
    let recording = false;
    let customWish = false;

    date.value = new Date(Date.now() - new Date().getTimezoneOffset() * 60000).toISOString().slice(0, 10);

    function photoLimit() {
        return mode === 'poster' ? CONFIG.photos.posterCount : CONFIG.photos.clipCount;
    }

    function readDraft() {
        return {
            name: name.value.trim(),
            date: date.value,
            wish: wish.value.trim(),
            photos: getMemorialPhotos(photoLimit()),
            theme: getThemeById(STATE.themeId),
            watermark: getEntitlement().watermark,
        };
    }

    function clearDownload() {
        draft++;
        if (downloadUrl) URL.revokeObjectURL(downloadUrl);
        downloadUrl = undefined;
        download.hidden = true;
        download.removeAttribute('href');
    }

    function offerDownload(blob, filename) {
        downloadUrl = URL.createObjectURL(blob);
        download.href = downloadUrl;
        download.download = filename;
        download.hidden = false;
    }

    function stopVideo() {
        playing?.abort();
        playing = undefined;
        recording = false;
        fields.disabled = false;
        playButton.textContent = '播放预览';
        progress.hidden = true;
    }

    function refresh() {
        stopVideo();
        clearDownload();
        const data = readDraft();
        const poster = mode === 'poster';
        const [width, height] = poster ? POSTER_SIZES[size.value] : [720, 1280];
        canvas.width = 720;
        canvas.height = Math.round(720 * height / width);
        canvas.style.setProperty('--preview-ratio', canvas.width / canvas.height);
        if (poster) drawPoster(canvas, data);
        else drawClip(canvas, data, 0);
        const compatible = poster || canRecordClip(canvas);
        exportButton.disabled = !data.photos.length || !compatible;
        playButton.disabled = !data.photos.length;
        status.textContent = data.photos.length
            ? `已使用相册中的 ${data.photos.length} 张照片${poster ? ' · PNG' : ' · 竖屏 720 × 1280'}`
            : '请先在圣诞树上导入至少 1 张照片。';
        if (data.photos.length && !compatible) status.textContent = '当前浏览器可以预览短片，导出请使用支持视频录制的浏览器。';
    }

    function open(nextMode) {
        mode = nextMode;
        const poster = mode === 'poster';
        title.textContent = poster ? '专属纪念海报' : '15 秒回忆短片';
        sizeRow.hidden = !poster;
        playButton.hidden = poster;
        exportButton.textContent = poster ? '下载海报' : '生成短片';
        if (!customWish) wish.value = STATE.greeting;
        refresh();
        dialog.showModal();
    }

    async function exportPoster() {
        const data = readDraft();
        if (!data.photos.length) return;
        clearDownload();
        const version = draft;
        exportButton.disabled = true;
        status.textContent = '正在生成高清海报…';
        try {
            const grant = await consumeExport('poster');
            data.watermark = grant.watermark;
            data.photos = await loadMemorialPhotos(photoLimit());
            if (version !== draft || !dialog.open) return;
            const output = document.createElement('canvas');
            [output.width, output.height] = POSTER_SIZES[size.value];
            drawPoster(output, data);
            const blob = await new Promise((resolve) => output.toBlob(resolve, 'image/png'));
            if (!blob) throw new Error('PNG 生成失败');
            if (version !== draft || !dialog.open) return;
            const format = size.value === 'phone' ? '手机壁纸' : 'A4';
            offerDownload(blob, `星愿纪念海报-${format}${data.date ? `-${data.date}` : ''}.png`);
            status.textContent = '海报已生成，可以保存 PNG。';
            download.click();
        } catch (error) {
            if (version !== draft) return;
            console.error('[tree] 海报生成失败', error);
            status.textContent = '海报生成失败，请重试。';
        } finally {
            if (version === draft) exportButton.disabled = false;
        }
    }

    async function runClip(shouldRecord) {
        if (playing) {
            refresh();
            return;
        }
        const data = readDraft();
        if (!data.photos.length) return;

        const controller = new AbortController();
        playing = controller;
        recording = shouldRecord;
        exportButton.disabled = true;
        fields.disabled = shouldRecord;
        playButton.disabled = shouldRecord;
        playButton.textContent = shouldRecord ? '播放预览' : '停止预览';
        progress.hidden = false;
        progress.value = 0;
        status.textContent = shouldRecord ? '正在生成短片，约需 15 秒，请保持页面开启。' : '正在播放 15 秒预览。';
        if (shouldRecord) clearDownload();

        try {
            if (shouldRecord) {
                const grant = await consumeExport('video');
                data.watermark = grant.watermark;
                data.photos = await loadMemorialPhotos(photoLimit());
                if (playing !== controller) return;
            }
            const playback = shouldRecord ? recordClip : playClip;
            const blob = await playback(canvas, data, controller.signal, (time) => { progress.value = time; });
            if (playing !== controller) return;
            if (blob) {
                const extension = blob.type.startsWith('video/mp4') ? 'mp4' : 'webm';
                offerDownload(blob, `星愿回忆短片${data.date ? `-${data.date}` : ''}.${extension}`);
                status.textContent = `短片已生成，可以保存 ${extension.toUpperCase()}。`;
            } else {
                status.textContent = '预览结束。';
            }
        } catch (error) {
            if (playing !== controller) return;
            console.error('[tree] 短片生成或预览失败', error);
            status.textContent = '短片处理失败，请重试或换一个浏览器。';
        } finally {
            if (playing === controller) {
                stopVideo();
                playButton.disabled = false;
                exportButton.disabled = !canRecordClip(canvas);
            }
        }
    }

    document.getElementById('memorial-poster-btn').addEventListener('click', () => open('poster'));
    document.getElementById('memorial-clip-btn').addEventListener('click', () => open('clip'));
    document.getElementById('memorial-close').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => {
        // close 事件可能在复用的弹窗重新打开后才派发。
        if (dialog.open) return;
        stopVideo();
        clearDownload();
    });
    wish.addEventListener('input', () => { customWish = true; });
    fields.addEventListener('input', refresh);
    playButton.addEventListener('click', () => runClip(false));
    exportButton.addEventListener('click', () => {
        if (mode === 'poster') exportPoster();
        else runClip(true);
    });
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden || !dialog.open || !playing) return;
        const wasRecording = recording;
        refresh();
        if (wasRecording) status.textContent = '页面离开前台，录制已停止。返回后可重新生成。';
    });

    return () => {
        if (dialog.open && !recording) refresh();
    };
}

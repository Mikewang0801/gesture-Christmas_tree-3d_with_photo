import { CLIP_DURATION, drawClip } from './memorial-art.js';

const FORMATS = ['video/mp4', 'video/webm;codecs=vp8', 'video/webm'];

export function canRecordClip(canvas) {
    return typeof canvas.captureStream === 'function'
        && typeof globalThis.MediaRecorder?.isTypeSupported === 'function'
        && FORMATS.some((type) => MediaRecorder.isTypeSupported(type));
}

export function playClip(canvas, data, signal, onProgress) {
    signal.throwIfAborted();
    return new Promise((resolve, reject) => {
        const start = performance.now();
        let frame;

        function settle(error) {
            cancelAnimationFrame(frame);
            signal.removeEventListener('abort', abort);
            if (error) reject(error);
            else resolve();
        }

        function abort() {
            settle(signal.reason);
        }

        function tick(now) {
            try {
                const time = Math.min(CLIP_DURATION, (now - start) / 1000);
                drawClip(canvas, data, time);
                onProgress(time);
                if (time < CLIP_DURATION) frame = requestAnimationFrame(tick);
                else frame = requestAnimationFrame(() => settle());
            } catch (error) {
                settle(error);
            }
        }

        signal.addEventListener('abort', abort, { once: true });
        frame = requestAnimationFrame(tick);
    });
}

export async function recordClip(canvas, data, signal, onProgress) {
    signal.throwIfAborted();
    drawClip(canvas, data, 0);
    const stream = canvas.captureStream(30);
    let recorder;
    try {
        for (const mimeType of FORMATS.filter((type) => MediaRecorder.isTypeSupported(type))) {
            try {
                const candidate = new MediaRecorder(stream, { mimeType, videoBitsPerSecond: 4_500_000 });
                candidate.start();
                recorder = candidate;
                break;
            } catch {
                // 浏览器可能宣称支持某个容器，但无法启动对应的编码器。
            }
        }
        if (!recorder) throw new Error('无法启动浏览器的视频编码器');

        const recorded = new Promise((resolve, reject) => {
            const chunks = [];
            recorder.addEventListener('dataavailable', ({ data: chunk }) => {
                if (chunk.size) chunks.push(chunk);
            });
            recorder.addEventListener('error', (event) => reject(event.error), { once: true });
            recorder.addEventListener('stop', () => {
                if (!chunks.length) {
                    reject(new Error('没有录制到视频帧'));
                    return;
                }
                resolve(new Blob(chunks, { type: recorder.mimeType || chunks[0].type }));
            }, { once: true });
        });

        const playing = playClip(canvas, data, signal, onProgress).then(() => {
            if (recorder.state !== 'inactive') recorder.stop();
        });
        const [blob] = await Promise.all([recorded, playing]);
        return blob;
    } finally {
        if (recorder && recorder.state !== 'inactive') recorder.stop();
        stream.getTracks().forEach((track) => track.stop());
    }
}

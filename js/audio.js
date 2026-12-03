/**
 * 纯前端 Web Audio 八音盒合成器、本地音乐播放与麦克风「吹散星尘」彩蛋。
 * 零外部音频资源依赖，默认全部静音/关闭，仅在用户主动点击时开启。
 */

const NOTE_FREQ = {
    C4: 261.63, D4: 293.66, E4: 329.63, F4: 349.23, G4: 392.0, A4: 440.0, B4: 493.88,
    C5: 523.25, D5: 587.33, E5: 659.25, F5: 698.46, G5: 783.99, A5: 880.0, B5: 987.77,
    C6: 1046.5,
};

// [音名 | null(休止), 拍数]
const BUILTIN_TRACKS = [
    {
        name: '八音盒 · 铃儿响叮当',
        bpm: 132,
        notes: [
            ['E5', 1], ['E5', 1], ['E5', 2],
            ['E5', 1], ['E5', 1], ['E5', 2],
            ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
            ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
            ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
            ['E5', 1], ['D5', 1], ['D5', 1], ['E5', 1], ['D5', 2], ['G5', 2],
            ['E5', 1], ['E5', 1], ['E5', 2],
            ['E5', 1], ['E5', 1], ['E5', 2],
            ['E5', 1], ['G5', 1], ['C5', 1.5], ['D5', 0.5], ['E5', 4],
            ['F5', 1], ['F5', 1], ['F5', 1.5], ['F5', 0.5],
            ['F5', 1], ['E5', 1], ['E5', 1], ['E5', 0.5], ['E5', 0.5],
            ['G5', 1], ['G5', 1], ['F5', 1], ['D5', 1], ['C5', 4],
        ],
    },
    {
        name: '八音盒 · 平安夜',
        bpm: 88,
        notes: [
            ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
            ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
            ['D5', 2], ['D5', 1], ['B4', 3],
            ['C5', 2], ['C5', 1], ['G4', 3],
            ['A4', 2], ['A4', 1], ['C5', 1.5], ['B4', 0.5], ['A4', 1],
            ['G4', 1.5], ['A4', 0.5], ['G4', 1], ['E4', 3],
            ['D5', 2], ['D5', 1], ['F5', 1.5], ['D5', 0.5], ['B4', 1],
            ['C5', 3], ['E5', 3],
            ['C5', 1.5], ['G4', 0.5], ['E4', 1], ['G4', 1.5], ['F4', 0.5], ['D4', 1], ['C4', 4],
        ],
    },
    {
        name: '八音盒 · 祝你圣诞快乐',
        bpm: 126,
        notes: [
            ['G4', 1], ['C5', 1], ['C5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 0.5], ['A4', 1], ['A4', 1],
            ['A4', 1], ['D5', 1], ['D5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 0.5], ['B4', 1], ['G4', 1],
            ['G4', 1], ['E5', 1], ['E5', 0.5], ['F5', 0.5], ['E5', 0.5], ['D5', 0.5], ['C5', 1], ['A4', 1],
            ['G4', 0.5], ['G4', 0.5], ['A4', 1], ['D5', 1], ['B4', 1], ['C5', 3],
        ],
    },
];

let ctx = null;
let masterGain = null;
let analyser = null;
let freqBins = null;

let playing = false;
let trackIndex = 0;
let noteIndex = 0;
let timerId = null;
let synthEnergy = 0;

// 本地音频播放支持
let customAudioEl = null;
let customAudioUrl = null;
let customSource = null;
let customTrackName = '';
let usingCustomAudio = false;

// 麦克风吹气检测
let micStream = null;
let micAnalyser = null;
let micTimeData = null;
let micActive = false;
let micCallback = null;
let lastMicBurstAt = 0;

function ensureAudioContext() {
    if (ctx) {
        if (ctx.state === 'suspended') ctx.resume();
        return ctx;
    }
    const AudioCtx = window.AudioContext || window.webkitAudioContext;
    if (!AudioCtx) return null;

    ctx = new AudioCtx();
    masterGain = ctx.createGain();
    masterGain.gain.value = 0.28;

    analyser = ctx.createAnalyser();
    analyser.fftSize = 128;
    freqBins = new Uint8Array(analyser.frequencyBinCount);

    // 轻柔延迟混响，营造八音盒空灵空间感
    const delay = ctx.createDelay(0.5);
    delay.delayTime.value = 0.22;
    const feedback = ctx.createGain();
    feedback.gain.value = 0.24;
    delay.connect(feedback);
    feedback.connect(delay);

    masterGain.connect(analyser);
    masterGain.connect(delay);
    delay.connect(analyser);
    analyser.connect(ctx.destination);

    return ctx;
}

function playMusicBoxNote(freq, durationSec) {
    if (!ctx || !masterGain || !freq) return;
    const now = ctx.currentTime;

    const osc1 = ctx.createOscillator();
    const osc2 = ctx.createOscillator();
    const noteGain = ctx.createGain();

    osc1.type = 'sine';
    osc1.frequency.setValueAtTime(freq, now);

    osc2.type = 'triangle';
    osc2.frequency.setValueAtTime(freq * 2, now);

    const harmonicGain = ctx.createGain();
    harmonicGain.gain.value = 0.16;

    osc1.connect(noteGain);
    osc2.connect(harmonicGain);
    harmonicGain.connect(noteGain);
    noteGain.connect(masterGain);

    noteGain.gain.setValueAtTime(0.0001, now);
    noteGain.gain.exponentialRampToValueAtTime(0.62, now + 0.012);
    noteGain.gain.exponentialRampToValueAtTime(0.0001, now + Math.max(0.45, durationSec * 1.15));

    const stopAt = now + Math.max(0.5, durationSec * 1.25);
    osc1.start(now);
    osc2.start(now);
    osc1.stop(stopAt);
    osc2.stop(stopAt);

    synthEnergy = 0.9;
}

function scheduleNextNote() {
    if (!playing || usingCustomAudio) return;
    const track = BUILTIN_TRACKS[trackIndex];
    const [noteName, beats] = track.notes[noteIndex];
    const beatSec = 60 / track.bpm;
    const durSec = beats * beatSec;

    if (noteName && NOTE_FREQ[noteName]) {
        playMusicBoxNote(NOTE_FREQ[noteName], durSec);
    }

    noteIndex = (noteIndex + 1) % track.notes.length;
    timerId = window.setTimeout(scheduleNextNote, durSec * 1000);
}

export function toggleMusic() {
    const audioCtx = ensureAudioContext();
    if (!audioCtx) return { playing: false, label: '当前浏览器不支持音频' };

    if (playing) {
        pauseMusic();
    } else {
        playing = true;
        if (usingCustomAudio && customAudioEl) {
            customAudioEl.play().catch(() => {});
        } else {
            scheduleNextNote();
        }
    }
    return getMusicState();
}

export function pauseMusic() {
    playing = false;
    if (timerId) {
        clearTimeout(timerId);
        timerId = null;
    }
    if (customAudioEl && !customAudioEl.paused) {
        customAudioEl.pause();
    }
}

export function nextTrack() {
    ensureAudioContext();
    if (usingCustomAudio) {
        usingCustomAudio = false;
        if (customAudioEl) customAudioEl.pause();
    } else {
        trackIndex = (trackIndex + 1) % BUILTIN_TRACKS.length;
    }
    noteIndex = 0;
    if (timerId) {
        clearTimeout(timerId);
        timerId = null;
    }
    if (playing) {
        scheduleNextNote();
    }
    return getMusicState();
}

export function loadCustomAudio(file) {
    if (!file) return getMusicState();
    const audioCtx = ensureAudioContext();
    if (!audioCtx) return getMusicState();

    if (customAudioUrl) URL.revokeObjectURL(customAudioUrl);
    customAudioUrl = URL.createObjectURL(file);
    customTrackName = file.name.replace(/\.[^.]+$/, '');

    if (!customAudioEl) {
        customAudioEl = new Audio();
        customAudioEl.loop = true;
        customAudioEl.crossOrigin = 'anonymous';
        customSource = audioCtx.createMediaElementSource(customAudioEl);
        customSource.connect(analyser);
    }

    if (timerId) {
        clearTimeout(timerId);
        timerId = null;
    }

    customAudioEl.src = customAudioUrl;
    usingCustomAudio = true;
    playing = true;
    customAudioEl.play().catch(() => {});
    return getMusicState();
}

export function getMusicState() {
    const trackName = usingCustomAudio ? `自定义 · ${customTrackName}` : BUILTIN_TRACKS[trackIndex].name;
    return { playing, trackName, usingCustomAudio };
}

/** 开启/关闭麦克风吹散星尘彩蛋（默认关闭）。 */
export async function toggleMicBlow(onBurst) {
    if (micActive) {
        stopMicBlow();
        return { active: false, message: '麦克风吹散星尘已关闭' };
    }

    if (!navigator.mediaDevices?.getUserMedia) {
        return { active: false, error: true, message: '当前浏览器不支持麦克风权限' };
    }

    const audioCtx = ensureAudioContext();
    if (!audioCtx) {
        return { active: false, error: true, message: '音频引擎初始化失败' };
    }

    try {
        micStream = await navigator.mediaDevices.getUserMedia({ audio: true });
        const micSrc = audioCtx.createMediaStreamSource(micStream);
        micAnalyser = audioCtx.createAnalyser();
        micAnalyser.fftSize = 256;
        micTimeData = new Uint8Array(micAnalyser.fftSize);
        micSrc.connect(micAnalyser);

        micCallback = onBurst;
        micActive = true;
        return { active: true, message: '麦克风已开启，轻轻吹口气试试' };
    } catch (err) {
        console.warn('[tree] 麦克风权限不可用', err);
        stopMicBlow();
        return { active: false, error: true, message: '未获得麦克风权限，吹雪彩蛋未开启' };
    }
}

export function stopMicBlow() {
    micActive = false;
    micCallback = null;
    if (micStream) {
        micStream.getTracks().forEach((t) => t.stop());
        micStream = null;
    }
    micAnalyser = null;
    micTimeData = null;
}

export function isMicBlowActive() {
    return micActive;
}

/** 每帧读取播放与麦克风能量，返回 [0, 1] 平滑律动能量。 */
export function updateAudioEnergy(dt) {
    synthEnergy = Math.max(0, synthEnergy - dt * 2.2);

    let level = synthEnergy;
    if (playing && usingCustomAudio && analyser && freqBins) {
        analyser.getByteFrequencyData(freqBins);
        let sum = 0;
        const bins = Math.min(20, freqBins.length);
        for (let i = 0; i < bins; i++) sum += freqBins[i];
        level = Math.max(level, Math.min(1, sum / (bins * 165)));
    }

    if (micActive && micAnalyser && micTimeData) {
        micAnalyser.getByteTimeDomainData(micTimeData);
        let sq = 0;
        for (let i = 0; i < micTimeData.length; i++) {
            const v = (micTimeData[i] - 128) / 128;
            sq += v * v;
        }
        const rms = Math.sqrt(sq / micTimeData.length);
        const now = performance.now();
        if (rms > 0.12 && now - lastMicBurstAt > 1800) {
            lastMicBurstAt = now;
            micCallback?.(Math.min(1.6, rms * 5.2));
        }
    }

    return Math.max(0, Math.min(1, level));
}

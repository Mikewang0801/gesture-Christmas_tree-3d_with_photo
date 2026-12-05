/**
 * MediaPipe 多手势识别（支持 9 种单手与双手彩蛋手势）：
 * - 单手：握拳(聚树)、张开手掌(星云+控视角)、捏合(看照片)、比耶(切风格)、点赞(烟花流星)、单指(魔法仙女棒)、OK(灯光秀)
 * - 双手：双手比心(3D爱心星云)、快速击掌(极光脉冲+烟花)、双手拉扯(隔空缩放)
 *
 * 设计原则：无摄像头、拒绝授权、CDN 不可达时完全不影响 3D 场景与键鼠玩法。
 */
import { CONFIG, STATE } from './config.js';
import { noteTreeInteraction, setStatus, setDebug } from './ui.js';
import { canGesture, showLocked } from './entitlements.js';

const WASM_PATH = '/vendor/mediapipe/wasm';
const MODEL_PATH = '/vendor/mediapipe/hand_landmarker.task';

const ERROR_LIMIT = 30;

let handLandmarker = null;
let video = null;
let cameraStream = null;
let predicting = false;
let resuming = false;
let lifecycleBound = false;
let lastVideoTime = -1;
let consecutiveErrors = 0;
let gestureActions = {};

// 离散触发防抖状态
let pendingName = '';
let pendingSince = 0;
let cooldownUntil = 0;
let recentMaxPalmDist = 0;
let recentMaxAt = 0;
let pinchWasActive = false;
let pinchLatch = false;
let pinchFrames = 0;
let okFrames = 0;
let cpuFallbackTried = false;
let recovering = false;

function streamAlive() {
    return cameraStream?.getVideoTracks().some((track) => track.readyState === 'live');
}

function ensurePrediction() {
    if (predicting) return;
    predicting = true;
    requestAnimationFrame(predictWebcam);
}

function attachStream(stream) {
    cameraStream = stream;
    video.srcObject = stream;
    stream.getVideoTracks().forEach((track) => track.addEventListener('ended', handleTrackEnded));
    video.play?.().catch(() => {});
    ensurePrediction();
    setStatus('摄像头已开启，伸手试试吧');
}

function showCameraStartButton() {
    const btn = document.getElementById('camera-start');
    if (!btn) return;
    btn.hidden = false;
    btn.disabled = false;
    btn.textContent = '开启摄像头玩手势';
}

async function acquireCamera(statusText) {
    setStatus(statusText);
    return navigator.mediaDevices.getUserMedia({
        video: { width: { ideal: 640 }, height: { ideal: 480 }, frameRate: { ideal: 30 } },
    });
}

async function resumeCamera() {
    if (!handLandmarker || resuming) return;
    if (streamAlive()) {
        video.play?.().catch(() => {});
        ensurePrediction();
        return;
    }
    resuming = true;
    try {
        attachStream(await acquireCamera('正在恢复摄像头…'));
    } catch (err) {
        console.warn('[tree] 摄像头恢复失败', err);
        disableWebcamUI('摄像头已断开 · 点按钮重新开启');
        showCameraStartButton();
    } finally {
        resuming = false;
    }
}

function handleTrackEnded() {
    if (!document.hidden) resumeCamera();
}

function bindLifecycleResume() {
    if (lifecycleBound) return;
    lifecycleBound = true;
    document.addEventListener('visibilitychange', () => {
        if (!document.hidden) resumeCamera();
    });
    window.addEventListener('pageshow', resumeCamera);
}

export async function initGestures(actions = {}) {
    gestureActions = actions;
    video = document.getElementById('webcam');
    bindLifecycleResume();

    if (!navigator.mediaDevices?.getUserMedia) {
        disableWebcamUI('浏览器不支持摄像头 · 鼠标键盘照常可用');
        return false;
    }

    // 模型已加载过（切后台回来、流断开重连）：只恢复摄像头，不重新加载模型。
    if (handLandmarker) {
        try {
            if (streamAlive()) {
                video.play?.().catch(() => {});
                ensurePrediction();
                setStatus('摄像头已开启，伸手试试吧');
            } else {
                attachStream(await acquireCamera('正在恢复摄像头…'));
            }
            return true;
        } catch (err) {
            console.warn('[tree] 摄像头恢复失败', err);
            disableWebcamUI('摄像头已断开 · 点按钮重新开启');
            return false;
        }
    }

    let stream;
    try {
        stream = await acquireCamera('正在请求摄像头权限…');
    } catch (err) {
        console.warn('[tree] 摄像头不可用', err);
        if (err?.name === 'NotAllowedError') {
            disableWebcamUI('摄像头权限未授予 · 允许后点按钮重试');
        } else if (err?.name === 'NotFoundError' || err?.name === 'OverconstrainedError') {
            disableWebcamUI('未检测到摄像头 · 鼠标键盘照常可用');
        } else {
            disableWebcamUI('未开启摄像头 · 鼠标键盘照常可用');
        }
        return false;
    }

    try {
        setStatus('摄像头已授权，正在加载手势模型…');
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
        handLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'GPU' },
            runningMode: 'VIDEO',
            numHands: 2,
        });
    } catch (err) {
        console.warn('[tree] 手势模型加载失败，仅键鼠交互可用', err);
        stream.getTracks().forEach((track) => track.stop());
        disableWebcamUI('手势模型加载失败 · 鼠标键盘照常可用');
        return false;
    }

    attachStream(stream);
    return true;
}

function disableWebcamUI(message) {
    setStatus(message);
}

/** GPU 推理在部分设备上会连续抛错，自动换 CPU 兼容模式重试一次。 */
async function recoverWithCpuDelegate() {
    try {
        const { FilesetResolver, HandLandmarker } = await import('@mediapipe/tasks-vision');
        const vision = await FilesetResolver.forVisionTasks(WASM_PATH);
        const cpuLandmarker = await HandLandmarker.createFromOptions(vision, {
            baseOptions: { modelAssetPath: MODEL_PATH, delegate: 'CPU' },
            runningMode: 'VIDEO',
            numHands: 2,
        });
        handLandmarker?.close?.();
        handLandmarker = cpuLandmarker;
        consecutiveErrors = 0;
        lastVideoTime = -1;
        setStatus('摄像头已开启，伸手试试吧');
    } catch (err) {
        console.warn('[tree] CPU 兼容模式恢复失败', err);
        setStatus('手势识别异常 · 鼠标键盘照常可用');
    } finally {
        recovering = false;
    }
}

function predictWebcam() {
    requestAnimationFrame(predictWebcam);

    if (!handLandmarker || video.currentTime === lastVideoTime || document.querySelector('dialog[open]')) return;
    lastVideoTime = video.currentTime;

    try {
        processGestures(handLandmarker.detectForVideo(video, performance.now()));
    } catch (err) {
        if (++consecutiveErrors === ERROR_LIMIT) {
            console.warn(`[tree] 手势识别连续 ${ERROR_LIMIT} 帧异常`, err);
            setDebug(`识别异常 ${err?.name || 'Error'} · 正在切换兼容模式…`);
            if (!cpuFallbackTried && !recovering) {
                cpuFallbackTried = true;
                recovering = true;
                setStatus('手势识别不稳定 · 正在切换兼容模式…');
                recoverWithCpuDelegate();
            } else {
                setStatus('手势识别异常 · 鼠标键盘照常可用');
            }
        }
        return;
    }

    consecutiveErrors = 0;
}

function dist2D(a, b) {
    return Math.hypot(a.x - b.x, a.y - b.y);
}

function isFingerExtended(lm, tipIdx, pipIdx, handSize) {
    const wrist = lm[0];
    const tipDist = dist2D(lm[tipIdx], wrist);
    const pipDist = dist2D(lm[pipIdx], wrist);
    return tipDist > pipDist * 1.12 && tipDist / handSize > 1.42;
}

function analyzeHand(lm) {
    const wrist = lm[0];
    const middleMCP = lm[9];
    const handSize = dist2D(middleMCP, wrist);
    if (handSize < CONFIG.gestures.minHandSize) return null;

    const tips = [lm[8], lm[12], lm[16], lm[20]];
    const avgTipDist = tips.reduce((s, t) => s + dist2D(t, wrist), 0) / tips.length;
    const extensionRatio = avgTipDist / handSize;
    const pinchRatio = dist2D(lm[4], lm[8]) / handSize;

    const indexExt = isFingerExtended(lm, 8, 6, handSize);
    const middleExt = isFingerExtended(lm, 12, 10, handSize);
    const ringExt = isFingerExtended(lm, 16, 14, handSize);
    const pinkyExt = isFingerExtended(lm, 20, 18, handSize);

    // 中/无名/小指的伸展强度（指尖到手腕距离 ÷ PIP 到手腕距离），用于区分 OK 与捏合
    const extScore = (tipIdx, pipIdx) => dist2D(lm[tipIdx], wrist) / Math.max(dist2D(lm[pipIdx], wrist), 1e-6);
    const okOthers = [extScore(12, 10), extScore(16, 14), extScore(20, 18)]
        .filter((s) => s > 1.22).length;

    const thumbFar = dist2D(lm[4], lm[9]) / handSize > 0.85;
    const thumbUp = thumbFar && lm[4].y < lm[3].y && !indexExt && !middleExt && !ringExt && !pinkyExt;

    return {
        lm,
        handSize,
        extensionRatio,
        pinchRatio,
        indexExt,
        middleExt,
        ringExt,
        pinkyExt,
        okOthers,
        thumbUp,
        palmCenter: middleMCP,
    };
}

/** 要求离散彩蛋手势持续 holdMs 才触发，并设置冷却避免连发。 */
function triggerHeldGesture(name, now, fn) {
    if (now < cooldownUntil) return false;
    if (pendingName !== name) {
        pendingName = name;
        pendingSince = now;
        return false;
    }
    if (now - pendingSince >= CONFIG.gestures.holdMs) {
        cooldownUntil = now + CONFIG.gestures.cooldownMs;
        pendingName = '';
        fn?.();
        return true;
    }
    return false;
}

function clearPending(except = '') {
    if (pendingName && pendingName !== except) {
        pendingName = '';
    }
}

function processGestures(result) {
    const landmarksList = result.landmarks || [];
    if (!landmarksList.length) {
        STATE.hand.detected = false;
        pinchWasActive = false;
        pinchLatch = false;
        pinchFrames = 0;
        okFrames = 0;
        clearPending();
        setStatus('未检测到手部');
        setDebug('等待识别手部…');
        return;
    }

    const hands = landmarksList.map(analyzeHand).filter(Boolean);
    if (!hands.length) {
        STATE.hand.detected = false;
        return;
    }

    const now = performance.now();
    const g = CONFIG.gestures;
    const primary = hands[0];

    STATE.hand.detected = true;
    STATE.hand.x = -(primary.palmCenter.x - 0.5) * 2;
    STATE.hand.y = (primary.palmCenter.y - 0.5) * 2;

    // 1. 双手彩蛋优先判断
    if (STATE.twoHandsEnabled && hands.length >= 2) {
        const h1 = hands[0];
        const h2 = hands[1];
        const palmDist = dist2D(h1.palmCenter, h2.palmCenter);

        if (palmDist > recentMaxPalmDist || now - recentMaxAt > 420) {
            recentMaxPalmDist = palmDist;
            recentMaxAt = now;
        }

        // 👏 快速击掌
        if (canGesture('clap') && recentMaxPalmDist > g.clapOpenDist && palmDist < g.clapCloseDist && now >= cooldownUntil) {
            noteTreeInteraction();
            cooldownUntil = now + 2000;
            recentMaxPalmDist = 0;
            gestureActions.triggerAurora?.();
            gestureActions.triggerFireworks?.();
            setStatus('👏 击掌 · 极光烟花绽放');
            setDebug(`双手距 ${palmDist.toFixed(2)} · 识别 双手击掌`);
            return;
        }

        // 🫶 双手比心（双拇指尖靠近 & 双食指尖靠近）
        const thumbPairDist = dist2D(h1.lm[4], h2.lm[4]);
        const indexPairDist = dist2D(h1.lm[8], h2.lm[8]);
        if (canGesture('heart') && thumbPairDist < g.heartTipDist && indexPairDist < g.heartTipDist) {
            noteTreeInteraction();
            setDebug(`双拇距 ${thumbPairDist.toFixed(2)} · 双食距 ${indexPairDist.toFixed(2)} · 识别 双手比心`);
            setStatus('🫶 保持比心…');
            triggerHeldGesture('HEART', now, () => {
                gestureActions.enterHeartMode?.();
                setStatus('🫶 双手比心 · 3D 爱心星云');
            });
            return;
        }

        // 👐 双手拉扯隔空缩放
        if (canGesture('scale') && h1.extensionRatio > g.openExtensionRatio && h2.extensionRatio > g.openExtensionRatio) {
            noteTreeInteraction();
            const norm = Math.max(0, Math.min(1, (palmDist - 0.16) / 0.48));
            STATE.targetScaleFactor = 0.72 + norm * 0.78;
            setStatus('👐 双手调节大小');
            setDebug(`双掌距 ${palmDist.toFixed(2)} · 缩放 ${STATE.targetScaleFactor.toFixed(2)}x · 双手缩放`);
            return;
        }
    }

    // 2. 单手手势识别
    let detectedLabel;

    // 捏合滞回：进入阈值严、退出阈值松，避免临界抖动在捏合/OK 间反复跳
    pinchLatch = pinchLatch ? primary.pinchRatio < 0.45 : primary.pinchRatio < g.pinchRatio;
    const okCond = pinchLatch && primary.okOthers >= 2 && !primary.indexExt;
    const pinchCond = pinchLatch && !okCond;
    okFrames = okCond ? okFrames + 1 : 0;
    pinchFrames = pinchCond ? pinchFrames + 1 : 0;

    if (primary.extensionRatio < g.fistExtensionRatio && !primary.thumbUp && primary.pinchRatio > 0.45) {
        // ✊ 握拳：聚成圣诞树
        clearPending();
        pinchWasActive = false;
        STATE.mode = 'TREE';
        STATE.focusTarget = null;
        detectedLabel = '✊ 握拳 · 聚成圣诞树';
    } else if (okCond) {
        // 👌 OK：灯光秀派对模式（稳定约 8 帧才触发，单帧误判不算）
        pinchWasActive = false;
        detectedLabel = '👌 OK · 切换灯光律动';
        if (!canGesture('ok')) showLocked('OK 手势');
        else if (okFrames >= 8 && now >= cooldownUntil) {
            cooldownUntil = now + g.cooldownMs;
            okFrames = 0;
            gestureActions.togglePartyMode?.();
        }
    } else if (pinchCond) {
        // 🤏 捏合：抓取放大照片（稳定 3 帧才触发，避免单帧噪声误触发）
        clearPending();
        if (pinchFrames >= 3 && (!pinchWasActive || STATE.mode !== 'FOCUS')) {
            pinchWasActive = true;
            gestureActions.focusNextOrRandom?.();
        }
        detectedLabel = '🤏 捏合 · 聚焦照片';
    } else {
        pinchWasActive = false;

        if (primary.indexExt && primary.middleExt && !primary.ringExt && !primary.pinkyExt) {
            // ✌️ 比耶：切换下一种风格
            detectedLabel = '✌️ 比耶 · 切换下一种风格';
            if (canGesture('peace')) triggerHeldGesture('PEACE', now, () => {
                gestureActions.nextTheme?.();
            }); else showLocked('比耶切风格');
        } else if (primary.thumbUp) {
            // 👍 点赞：放烟花 & 流星雨
            detectedLabel = '👍 点赞 · 放圣诞烟花';
            if (canGesture('thumbs')) triggerHeldGesture('THUMBS_UP', now, () => {
                gestureActions.triggerFireworks?.();
            }); else showLocked('点赞烟花');
        } else if (primary.indexExt && !primary.middleExt && !primary.ringExt && !primary.pinkyExt) {
            // ☝️ 单指魔法棒：划出星尘轨迹
            clearPending();
            const nx = -(primary.lm[8].x - 0.5) * 2;
            const ny = -(primary.lm[8].y - 0.5) * 2;
            if (canGesture('index')) gestureActions.emitFingerTrail?.(nx, ny); else showLocked('单指星轨');
            detectedLabel = '☝️ 单指 · 魔法仙女棒';
        } else if (primary.extensionRatio > g.openExtensionRatio) {
            // 🖐️ 张开手掌：散开星云 + 操控视角
            clearPending();
            STATE.mode = 'SCATTER';
            STATE.focusTarget = null;
            detectedLabel = '🖐️ 张掌 · 星云漫游';
        } else {
            clearPending();
        }
    }

    if (detectedLabel) noteTreeInteraction();
    const status = detectedLabel || '手势识别中';
    setStatus(status);
    setDebug(
        `尺度 ${primary.handSize.toFixed(3)} · 伸展 ${primary.extensionRatio.toFixed(2)} · 捏合 ${primary.pinchRatio.toFixed(2)} · OK指 ${primary.okOthers}/3 · ${status}`
    );
}

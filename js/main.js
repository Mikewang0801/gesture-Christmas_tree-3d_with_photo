/**
 * 入口主模块：解析 URL 参数、初始化 3D 场景与多风格引擎、挂载交互彩蛋并运行主循环。
 */
import * as THREE from 'three';
import { CONFIG, STATE, applyQuality } from './config.js';
import { THEMES, DEFAULT_THEME_ID, getThemeById, getThemeIndex } from './themes.js';
import {
    initScene,
    applySceneTheme,
    updateSceneThemeLerp,
    composer,
    controls,
    camera,
    renderer,
    mainGroup,
    clock,
} from './scene.js';
import { createStardust, applyStardustTheme, updateStardust } from './stardust.js';
import { updateParticles } from './particle.js';
import {
    createTree,
    createDust,
    applyTreeTheme,
    updateStar,
    getOrnamentVisibility,
    getTopperGroup,
} from './tree.js';
import { createSnow, applySnowTheme, updateSnow } from './snow.js';
import {
    initPhotos,
    loadInitialPhotos,
    applyPhotoTheme,
    photoMeshGroup,
    focusPhotoByMesh,
    focusRandomPhoto,
    focusPhotoByStep,
    updatePhotoFocus,
    updatePhotoRotation,
} from './photos.js';
import { openAlbum } from './album.js';
import { applyWinterNight, giftGroup, initWinterNight, updateWinterNight } from './winter-night.js';
import {
    initEffects,
    spawnFireworks,
    spawnMeteorShower,
    emitTrailPoint,
    triggerStarWish,
    triggerAuroraPulse,
    updateEffects,
} from './effects.js';
import {
    toggleMusic,
    nextTrack,
    loadCustomAudio,
    toggleMicBlow,
    updateAudioEnergy,
} from './audio.js';
import { initGestures } from './gestures.js';
import {
    initUI,
    hideLoader,
    setStatus,
    syncThemeUI,
    syncGreetingUI,
    syncModeUI,
    syncMusicUI,
    syncMicUI,
    syncSettingsUI,
    showToast,
    showWishCard,
    noteTreeInteraction,
} from './ui.js';
import { initDemo, isDemoMode, updateDemo } from './demo.js';
import { canGesture, canTheme, initEntitlements, showLocked, unlockedThemes } from './entitlements.js';
import { damp } from './utils.js';

const WISH_QUOTES = [
    '⭐ 愿这棵星光圣诞树，点亮你整个冬天的温柔与幸运。',
    '✨ 所念皆如愿，星河常相伴，祝你圣诞快乐！',
    '❄️ 愿凛冬散尽，星河长明，岁岁常欢愉，万事皆胜意。',
    '🎁 愿每一份跨越山海的思念，都能在这片星光里闪闪发光。',
    '💫 把烦恼揉碎变成满天星尘，今晚只管开心与浪漫。',
];

let hasCustomGreeting = false;
let wishIndex = 0;

const raycaster = new THREE.Raycaster();
const pointerNDC = new THREE.Vector2();
const pointerPlane = new THREE.Plane();
const planeNormal = new THREE.Vector3();
const worldHit = new THREE.Vector3();
const localHit = new THREE.Vector3();
let pointerActiveUntil = 0;
let lastTrailAt = 0;
const memorialDialog = document.getElementById('memorial-dialog');
const albumDialog = document.getElementById('album-dialog');

function parseUrlParams() {
    const params = new URLSearchParams(location.search);
    const styleParam = params.get('style');
    if (styleParam && THEMES.some((t) => t.id === styleParam)) {
        STATE.themeId = styleParam;
    } else {
        STATE.themeId = DEFAULT_THEME_ID;
    }

    const theme = getThemeById(STATE.themeId);
    const wishParam = params.get('wish')?.trim();
    if (wishParam) {
        STATE.greeting = wishParam.slice(0, 24);
        hasCustomGreeting = true;
    } else {
        STATE.greeting = theme.defaultGreeting;
    }
}

function selectTheme(themeId, silent = false) {
    const theme = getThemeById(themeId);
    if (!canTheme(theme.id)) {
        showLocked(`风格「${theme.name}」`);
        return;
    }
    STATE.themeId = theme.id;

    applySceneTheme(theme);
    applyWinterNight(theme);
    applyStardustTheme(theme);
    applyTreeTheme(theme);
    applySnowTheme(theme);
    applyPhotoTheme(theme);
    syncThemeUI(theme);

    if (!hasCustomGreeting) {
        STATE.greeting = theme.defaultGreeting;
        syncGreetingUI(STATE.greeting);
    }

    if (!silent) {
        showToast(`已切换风格：${theme.name}（${theme.shortTag}）`);
    }
}

function nextTheme() {
    const unlocked = unlockedThemes(THEMES);
    if (!unlocked.length) return;
    const idx = unlocked.findIndex((theme) => theme.id === STATE.themeId);
    const next = unlocked[(idx + 1) % unlocked.length];
    selectTheme(next.id);
}

function setMode(mode) {
    STATE.mode = mode;
    if (mode !== 'FOCUS') {
        STATE.focusTarget = null;
    }
    syncModeUI(STATE.mode);
}

function triggerFireworksEffect() {
    if (!canGesture('thumbs')) {
        showLocked('烟花彩蛋');
        return;
    }
    noteTreeInteraction();
    const theme = getThemeById(STATE.themeId);
    spawnFireworks(theme.fireworkColors, 3);
    spawnMeteorShower(theme.paletteColors[0], 4);
    showToast('🎆 圣诞烟花与流星雨已绽放');
}

function triggerWish() {
    const theme = getThemeById(STATE.themeId);
    triggerStarWish(theme.topperEmissive);
    const quote = WISH_QUOTES[wishIndex % WISH_QUOTES.length];
    wishIndex++;
    showWishCard(quote);
}

const actions = {
    selectTheme,
    nextTheme,
    setMode,
    focusNextOrRandom() {
        if (STATE.mode === 'FOCUS') {
            focusPhotoByStep(1);
        } else {
            focusRandomPhoto();
        }
        syncModeUI(STATE.mode);
    },
    stepFocus(delta) {
        focusPhotoByStep(delta);
        syncModeUI(STATE.mode);
    },
    enterHeartMode() {
        if (!canGesture('heart')) {
            showLocked('爱心彩蛋');
            return;
        }
        STATE.mode = 'HEART';
        STATE.focusTarget = null;
        syncModeUI('HEART');
        const theme = getThemeById(STATE.themeId);
        spawnMeteorShower(theme.paletteColors[0], 4);
        showToast('🫶 已变形为 3D 跳动爱心星云');
    },
    toggleHeartMode() {
        noteTreeInteraction();
        if (STATE.mode === 'HEART') {
            setMode('TREE');
            showToast('🎄 已重新聚合成圣诞树');
        } else {
            actions.enterHeartMode();
        }
    },
    triggerFireworks: triggerFireworksEffect,
    triggerAurora() {
        const theme = getThemeById(STATE.themeId);
        triggerAuroraPulse(theme.paletteColors[0]);
    },
    togglePartyMode() {
        if (!canGesture('ok')) {
            showLocked('灯光律动');
            return;
        }
        STATE.partyMode = !STATE.partyMode;
        syncSettingsUI();
        showToast(STATE.partyMode ? '✨ 灯光节拍律动模式已开启' : '🌙 已恢复柔和星光模式');
    },
    emitFingerTrail(nx, ny) {
        pointerNDC.set(nx, ny);
        camera.getWorldDirection(planeNormal).negate();
        pointerPlane.setFromNormalAndCoplanarPoint(planeNormal, controls.target);
        raycaster.setFromCamera(pointerNDC, camera);
        if (raycaster.ray.intersectPlane(pointerPlane, worldHit)) {
            const theme = getThemeById(STATE.themeId);
            emitTrailPoint(worldHit, theme.paletteColors[0], 3);
            localHit.copy(worldHit);
            mainGroup.worldToLocal(localHit);
            STATE.pointer3D.x = localHit.x;
            STATE.pointer3D.y = localHit.y;
            STATE.pointer3D.z = localHit.z;
            STATE.pointer3D.active = true;
            pointerActiveUntil = performance.now() + 260;
        }
    },
    setGreeting(text, isCustom) {
        STATE.greeting = text;
        if (isCustom) hasCustomGreeting = true;
        syncGreetingUI(text);
    },
    resetGreeting() {
        hasCustomGreeting = false;
        const theme = getThemeById(STATE.themeId);
        STATE.greeting = theme.defaultGreeting;
        syncGreetingUI(STATE.greeting);
        showToast('已恢复当前风格默认祝福语');
    },
    toggleMusic() {
        const st = toggleMusic();
        syncMusicUI(st);
        if (st.playing) {
            showToast(`🎵 正在播放：${st.trackName}`);
        } else {
            showToast('🔇 音乐已暂停');
        }
    },
    nextTrack() {
        const st = nextTrack();
        syncMusicUI(st);
        showToast(`🎵 已切换曲目：${st.trackName}`);
    },
    loadCustomAudio(file) {
        const st = loadCustomAudio(file);
        syncMusicUI(st);
        showToast(`🎵 正在播放本地音乐：${st.trackName}`);
    },
    async toggleMicBlow() {
        const res = await toggleMicBlow((intensity) => {
            STATE.windBurst = Math.max(STATE.windBurst, intensity);
            const theme = getThemeById(STATE.themeId);
            spawnMeteorShower(theme.paletteColors[0], 3);
            showToast('🌬️ 呼~ 星尘与雪花被你吹散啦！', 1800);
        });
        syncMicUI(res.active);
        showToast(res.message);
    },
};

function setupPointerInteractions() {
    const dom = renderer.domElement;
    let downX = 0;
    let downY = 0;

    controls.addEventListener('start', noteTreeInteraction);
    controls.addEventListener('end', noteTreeInteraction);
    dom.addEventListener('wheel', noteTreeInteraction, { passive: true });

    dom.addEventListener('pointerdown', (e) => {
        downX = e.clientX;
        downY = e.clientY;
    });

    dom.addEventListener('pointerup', (e) => {
        if (isDemoMode()) return;
        if (Math.hypot(e.clientX - downX, e.clientY - downY) > 6) return;
        noteTreeInteraction();

        const rect = dom.getBoundingClientRect();
        pointerNDC.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        raycaster.setFromCamera(pointerNDC, camera);

        const targets = [...photoMeshGroup.children];
        if (giftGroup.visible) targets.push(giftGroup);
        const topper = getTopperGroup();
        if (topper && topper.visible) targets.push(topper);

        const hits = raycaster.intersectObjects(targets, true);
        if (hits.length > 0) {
            let obj = hits[0].object;
            while (obj) {
                if (obj.userData?.isTopper) {
                    triggerWish();
                    return;
                }
                if (obj.userData?.giftIndex !== undefined) {
                    openAlbum(obj.userData.giftIndex);
                    return;
                }
                if (focusPhotoByMesh(obj)) {
                    syncModeUI('FOCUS');
                    showToast('已放大回忆照片 · 点击空白处返回');
                    return;
                }
                obj = obj.parent;
            }
        }

        // 聚焦或爱心模式下点击空白区域恢复树形
        if (STATE.mode === 'FOCUS' || STATE.mode === 'HEART') {
            setMode('TREE');
        }
    });

    dom.addEventListener('pointermove', (e) => {
        if (isDemoMode()) return;
        const rect = dom.getBoundingClientRect();
        pointerNDC.set(
            ((e.clientX - rect.left) / rect.width) * 2 - 1,
            -((e.clientY - rect.top) / rect.height) * 2 + 1
        );
        camera.getWorldDirection(planeNormal).negate();
        pointerPlane.setFromNormalAndCoplanarPoint(planeNormal, controls.target);
        raycaster.setFromCamera(pointerNDC, camera);

        if (raycaster.ray.intersectPlane(pointerPlane, worldHit)) {
            localHit.copy(worldHit);
            mainGroup.worldToLocal(localHit);
            STATE.pointer3D.x = localHit.x;
            STATE.pointer3D.y = localHit.y;
            STATE.pointer3D.z = localHit.z;
            STATE.pointer3D.active = true;
            pointerActiveUntil = performance.now() + 260;

            const now = performance.now();
            if (now - lastTrailAt > 24) {
                lastTrailAt = now;
                const theme = getThemeById(STATE.themeId);
                emitTrailPoint(worldHit, theme.paletteColors[0], 1);
            }
        }
    });

    dom.addEventListener('pointerleave', () => {
        STATE.pointer3D.active = false;
    });
}

function boot() {
    const tier = applyQuality();
    parseUrlParams();
    const initialTheme = getThemeById(STATE.themeId);

    console.info(
        `[tree] 画质档位：${tier}（星尘 ${CONFIG.particles.stardustCount} / 装饰 ${CONFIG.particles.count} / 飘落 ${CONFIG.particles.snowCount}）· 当前风格：${initialTheme.name}`
    );

    initDemo({
        pickFocusTarget: focusRandomPhoto,
        spawnFirework: () => {
            const t = getThemeById(STATE.themeId);
            spawnFireworks(t.fireworkColors, 2);
        },
        nextTheme,
    });

    initScene();
    initWinterNight();
    applySceneTheme(initialTheme, true);
    applyWinterNight(initialTheme);

    createStardust(initialTheme);
    createTree(initialTheme);
    createDust(initialTheme);
    createSnow(initialTheme);
    initPhotos(initialTheme);
    initEffects();
    initUI(actions);
    initEntitlements(() => {
        if (!canTheme(STATE.themeId)) selectTheme(DEFAULT_THEME_ID, true);
        syncThemeUI(getThemeById(STATE.themeId));
    });
    setupPointerInteractions();

    animate();
    hideLoader();

    loadInitialPhotos();

    if (isDemoMode()) return;

    setStatus('点左下角开启摄像头，可用手势玩');
    const cameraStart = document.getElementById('camera-start');
    let gesturesStarting = false;
    cameraStart?.addEventListener('click', async () => {
        if (gesturesStarting) return;
        gesturesStarting = true;
        cameraStart.disabled = true;
        cameraStart.textContent = '正在请求摄像头权限…';
        const ok = await initGestures(actions);
        if (ok) {
            gesturesStarting = false;
            cameraStart.hidden = true;
        } else {
            gesturesStarting = false;
            cameraStart.disabled = false;
            cameraStart.textContent = '开启摄像头玩手势';
            console.info('[tree] 摄像头或手势不可用，可直接使用鼠标拖拽、点击照片/顶星与键盘快捷键。');
        }
    });
}

function animate() {
    requestAnimationFrame(animate);

    const dt = Math.min(clock.getDelta(), 0.1);
    // 静止背景，优先把渲染资源留给纪念作品预览和录制。
    if (memorialDialog.open || albumDialog.open) return;

    STATE.audioEnergy = updateAudioEnergy(dt);
    STATE.windBurst = Math.max(0, STATE.windBurst - dt * 0.65);

    if (STATE.pointer3D.active && performance.now() > pointerActiveUntil) {
        STATE.pointer3D.active = false;
    }

    STATE.scaleFactor = THREE.MathUtils.lerp(STATE.scaleFactor, STATE.targetScaleFactor, damp(5, dt));
    mainGroup.scale.setScalar(STATE.scaleFactor);

    updateDemo(dt, {
        pickFocusTarget: focusRandomPhoto,
        spawnFirework: () => {
            const t = getThemeById(STATE.themeId);
            spawnFireworks(t.fireworkColors, 2);
        },
        nextTheme,
    });

    updateRotation(dt);
    mainGroup.updateMatrixWorld(true);

    updatePhotoRotation(dt);
    updatePhotoFocus();
    updateWinterNight(dt, clock.elapsedTime);
    updateSceneThemeLerp(dt, STATE.audioEnergy);
    updateStardust(dt, STATE.mode, STATE.audioEnergy);
    updateParticles(dt, STATE.mode, STATE.focusTarget, getOrnamentVisibility(), STATE.audioEnergy);
    updateSnow(dt, STATE.windBurst);
    updateStar(dt, STATE.mode, STATE.audioEnergy);
    updateEffects(dt);

    controls.update();
    composer.render();
}

function updateRotation(dt) {
    if (STATE.mode === 'SCATTER' && STATE.hand.detected) {
        const targetY = STATE.hand.x * Math.PI * 0.9;
        const targetX = STATE.hand.y * Math.PI * 0.25;
        STATE.rotation.y += (targetY - STATE.rotation.y) * 3.0 * dt;
        STATE.rotation.x += (targetX - STATE.rotation.x) * 3.0 * dt;
    } else if (!STATE.userControllingCamera) {
        if (STATE.mode === 'HEART') {
            // 爱心模式下柔和转向正面并左右微幅摇摆，避免转到 90° 侧面看不出心形
            const targetY = Math.sin(clock.elapsedTime * 0.75) * 0.38;
            const twoPi = Math.PI * 2;
            let diff = (targetY - STATE.rotation.y) % twoPi;
            if (diff > Math.PI) diff -= twoPi;
            if (diff < -Math.PI) diff += twoPi;
            STATE.rotation.y += diff * damp(3.5, dt);
            STATE.rotation.x += (0 - STATE.rotation.x) * 3.0 * dt;
        } else {
            const spin = STATE.mode === 'TREE' ? 0.28 : 0.1;
            STATE.rotation.y += spin * dt;
            if (STATE.mode === 'TREE') {
                STATE.rotation.x += (0 - STATE.rotation.x) * 2.0 * dt;
            }
        }
    }

    mainGroup.rotation.y = STATE.rotation.y;
    mainGroup.rotation.x = STATE.rotation.x;
}

boot();

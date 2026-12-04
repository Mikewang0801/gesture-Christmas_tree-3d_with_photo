/**
 * GPU 自定义 Shader 高密度星尘引擎。
 *
 * 负责呈现抖音参考视频同款「细密发光星尘、分层波浪裙摆与地面银河光环」，
 * 并支持树形 / 星云 / 3D 跳动爱心无缝变形、切换光波与指针近场微扰。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { camera, mainGroup, renderer } from './scene.js';
import { computeTreePoint } from './themes.js';
import { damp, sampleHeartPoint } from './utils.js';

let stardustPoints = null;
let geometry = null;
let material = null;

let aFromPos;
let aToPos;
let aScatterPos;
let aHeartPos;
let aFromColor;
let aToColor;
let aSize;
let aPhase;
let aRole;

let themeMix = 1.0;
let switchWave = 99.0;
let scatterMix = 0.0;
let heartMix = 0.0;
let targetOpacity = 1.0;
let targetSizeScale = 1.0;
let scanEnabled = 0.0;

const _tmpPos = new THREE.Vector3();
const _tmpCol = new THREE.Color();

const VERTEX_SHADER = /* glsl */ `
attribute vec3 aFromPos;
attribute vec3 aToPos;
attribute vec3 aScatterPos;
attribute vec3 aHeartPos;
attribute vec3 aFromColor;
attribute vec3 aToColor;
attribute float aSize;
attribute float aPhase;
attribute float aRole;

uniform float uTime;
uniform float uThemeMix;
uniform float uSwitchWave;
uniform float uScatterMix;
uniform float uHeartMix;
uniform float uSizeScale;
uniform float uPixelRatio;
uniform float uScanEnabled;
uniform float uPartyBoost;
uniform float uAudioEnergy;
uniform float uWind;
uniform vec3 uPointerPos;
uniform float uPointerActive;

varying vec3 vColor;
varying float vAlpha;
varying float vTwinkle;

void main() {
    float themeT = smoothstep(0.0, 1.0, clamp(uThemeMix, 0.0, 1.0));
    vec3 treePos = mix(aFromPos, aToPos, themeT);
    vec3 baseColor = mix(aFromColor, aToColor, themeT);

    // 地面银河光环在树形状态下独立缓慢旋流（扁平地面环绕 Y 轴，倾斜星环保持倾角）
    float treeWeight = (1.0 - uScatterMix) * (1.0 - uHeartMix);
    if (aRole > 1.5 && treeWeight > 0.01) {
        if (treePos.y < -8.0) {
            float spin = uTime * 0.24 * treeWeight;
            float cs = cos(spin);
            float sn = sin(spin);
            treePos.xz = mat2(cs, -sn, sn, cs) * treePos.xz;
        } else {
            treePos.y += sin(uTime * 1.4 + aPhase) * 0.16 * treeWeight;
        }
    }

    vec3 p = mix(treePos, aScatterPos, uScatterMix);

    // 爱心模式下跟随轻微心跳脉冲
    float beat = 1.0 + 0.065 * sin(uTime * 4.2) + 0.025 * sin(uTime * 8.4);
    p = mix(p, aHeartPos * beat, uHeartMix);

    // 粒子细微呼吸漂浮
    float breathAmp = mix(0.08, 0.26, max(uScatterMix, uHeartMix));
    p.x += sin(uTime * 1.3 + aPhase) * breathAmp;
    p.y += cos(uTime * 1.1 + aPhase * 1.3) * breathAmp * 0.8;
    p.z += sin(uTime * 1.5 + aPhase * 0.7) * breathAmp;

    // 麦克风吹风微扰
    if (uWind > 0.001) {
        float wAng = uWind * 1.8 + aPhase;
        p.x += cos(wAng) * uWind * 4.2;
        p.y += sin(uTime * 3.2 + aPhase) * uWind * 2.0;
        p.z += sin(wAng) * uWind * 4.2;
    }

    // 风格切换扫描波
    float waveBand = smoothstep(3.2, 0.0, abs(p.y - uSwitchWave))
        * step(-14.5, uSwitchWave) * step(uSwitchWave, 16.5);
    vec2 radialDir = normalize(p.xz + vec2(0.0001, 0.0001));
    p.xz += radialDir * waveBand * 0.85;

    // 赛博霓虹扫描光波
    float scanY = mix(-13.0, 14.0, fract(uTime * 0.26));
    float scanBand = smoothstep(2.2, 0.0, abs(p.y - scanY)) * uScanEnabled * treeWeight;

    // 鼠标 / 食指魔法棒近场微扰
    float repel = 0.0;
    if (uPointerActive > 0.01) {
        vec3 delta = p - uPointerPos;
        float dist = length(delta);
        repel = smoothstep(4.5, 0.0, dist) * uPointerActive;
        p += normalize(delta + vec3(0.0, 0.001, 0.0)) * repel * 1.25;
    }

    float twinkle = 0.65 + 0.35 * sin(uTime * (aRole > 0.5 ? 3.8 : 2.2) + aPhase);
    float partyWave = uPartyBoost > 0.5
        ? (0.85 + 0.45 * sin(uTime * 5.2 - p.y * 0.45 + aPhase * 0.25))
        : 1.0;
    float audioBoost = 1.0 + uAudioEnergy * (aRole > 0.5 ? 0.65 : 0.32);

    vTwinkle = twinkle;
    vColor = baseColor * (0.88 + 0.25 * twinkle + waveBand * 0.65 + scanBand * 0.6 + repel * 0.45) * partyWave * audioBoost;
    vAlpha = clamp(0.62 + 0.38 * twinkle + waveBand * 0.35 + scanBand * 0.35, 0.0, 1.0);

    vec4 mvPosition = modelViewMatrix * vec4(p, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float ptSize = aSize * uSizeScale * uPixelRatio
        * (1.0 + waveBand * 0.45 + scanBand * 0.5 + repel * 0.4 + uAudioEnergy * 0.22)
        * (155.0 / max(10.0, -mvPosition.z));
    gl_PointSize = clamp(ptSize, 1.4, 38.0);
}
`;

const FRAGMENT_SHADER = /* glsl */ `
uniform float uOpacity;

varying vec3 vColor;
varying float vAlpha;
varying float vTwinkle;

void main() {
    vec2 uv = gl_PointCoord - 0.5;
    float d = length(uv);
    if (d > 0.5) discard;

    float core = exp(-d * d * 28.0);
    float halo = exp(-d * 6.5) * 0.52;
    float crossFlare = (exp(-abs(uv.x) * 26.0) * exp(-abs(uv.y) * 5.0)
        + exp(-abs(uv.y) * 26.0) * exp(-abs(uv.x) * 5.0)) * 0.32;

    float alpha = (core + halo + crossFlare * step(0.84, vTwinkle)) * vAlpha * uOpacity;
    if (alpha < 0.01) discard;

    gl_FragColor = vec4(vColor * (0.76 + core * 0.5), clamp(alpha, 0.0, 0.9));
}
`;

export function createStardust(initialTheme) {
    const count = CONFIG.particles.stardustCount;
    if (!count) return;

    geometry = new THREE.BufferGeometry();
    const dummyPos = new Float32Array(count * 3);
    aFromPos = new Float32Array(count * 3);
    aToPos = new Float32Array(count * 3);
    aScatterPos = new Float32Array(count * 3);
    aHeartPos = new Float32Array(count * 3);
    aFromColor = new Float32Array(count * 3);
    aToColor = new Float32Array(count * 3);
    aSize = new Float32Array(count);
    aPhase = new Float32Array(count);
    aRole = new Float32Array(count);

    const treeH = CONFIG.particles.treeHeight;
    const treeR = CONFIG.particles.treeRadius;

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        const { sizeMult, role } = computeTreePoint(initialTheme, i, count, treeH, treeR, _tmpPos, _tmpCol);

        dummyPos[i3] = _tmpPos.x;
        dummyPos[i3 + 1] = _tmpPos.y;
        dummyPos[i3 + 2] = _tmpPos.z;

        aFromPos[i3] = _tmpPos.x;
        aFromPos[i3 + 1] = _tmpPos.y;
        aFromPos[i3 + 2] = _tmpPos.z;
        aToPos[i3] = _tmpPos.x;
        aToPos[i3 + 1] = _tmpPos.y;
        aToPos[i3 + 2] = _tmpPos.z;

        aFromColor[i3] = _tmpCol.r;
        aFromColor[i3 + 1] = _tmpCol.g;
        aFromColor[i3 + 2] = _tmpCol.b;
        aToColor[i3] = _tmpCol.r;
        aToColor[i3 + 1] = _tmpCol.g;
        aToColor[i3 + 2] = _tmpCol.b;

        // 星云散开球壳点
        const r = 8 + Math.random() * 20;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        aScatterPos[i3] = r * Math.sin(phi) * Math.cos(theta);
        aScatterPos[i3 + 1] = r * Math.sin(phi) * Math.sin(theta);
        aScatterPos[i3 + 2] = r * Math.cos(phi);

        // 3D 跳动爱心点
        sampleHeartPoint(Math.random(), Math.random(), Math.random(), _tmpPos);
        aHeartPos[i3] = _tmpPos.x;
        aHeartPos[i3 + 1] = _tmpPos.y;
        aHeartPos[i3 + 2] = _tmpPos.z;

        aSize[i] = (0.72 + Math.random() * 0.78) * sizeMult;
        aPhase[i] = Math.random() * Math.PI * 2;
        aRole[i] = role;
    }

    geometry.setAttribute('position', new THREE.BufferAttribute(dummyPos, 3));
    geometry.setAttribute('aFromPos', new THREE.BufferAttribute(aFromPos, 3));
    geometry.setAttribute('aToPos', new THREE.BufferAttribute(aToPos, 3));
    geometry.setAttribute('aScatterPos', new THREE.BufferAttribute(aScatterPos, 3));
    geometry.setAttribute('aHeartPos', new THREE.BufferAttribute(aHeartPos, 3));
    geometry.setAttribute('aFromColor', new THREE.BufferAttribute(aFromColor, 3));
    geometry.setAttribute('aToColor', new THREE.BufferAttribute(aToColor, 3));
    geometry.setAttribute('aSize', new THREE.BufferAttribute(aSize, 1));
    geometry.setAttribute('aPhase', new THREE.BufferAttribute(aPhase, 1));
    geometry.setAttribute('aRole', new THREE.BufferAttribute(aRole, 1));

    targetOpacity = initialTheme.stardustOpacity;
    targetSizeScale = initialTheme.stardustSizeScale;
    scanEnabled = initialTheme.scanWave ? 1.0 : 0.0;

    material = new THREE.ShaderMaterial({
        uniforms: {
            uTime: { value: 0 },
            uThemeMix: { value: 1.0 },
            uSwitchWave: { value: 99.0 },
            uScatterMix: { value: 0.0 },
            uHeartMix: { value: 0.0 },
            uSizeScale: { value: targetSizeScale },
            uPixelRatio: { value: renderer ? renderer.getPixelRatio() : 1.0 },
            uScanEnabled: { value: scanEnabled },
            uPartyBoost: { value: 0.0 },
            uAudioEnergy: { value: 0.0 },
            uWind: { value: 0.0 },
            uPointerPos: { value: new THREE.Vector3() },
            uPointerActive: { value: 0.0 },
            uOpacity: { value: targetOpacity },
        },
        vertexShader: VERTEX_SHADER,
        fragmentShader: FRAGMENT_SHADER,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
    });

    stardustPoints = new THREE.Points(geometry, material);
    stardustPoints.frustumCulled = false;
    mainGroup.add(stardustPoints);
}

/** 平滑切换星尘风格：先固化当前插值态再写入新目标，保证快速连切不跳变。 */
export function applyStardustTheme(theme) {
    if (!geometry || !material) return;
    const count = CONFIG.particles.stardustCount;
    const treeH = CONFIG.particles.treeHeight;
    const treeR = CONFIG.particles.treeRadius;

    const t = themeMix <= 0 ? 0 : themeMix >= 1 ? 1 : themeMix * themeMix * (3 - 2 * themeMix);

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        aFromPos[i3] = aFromPos[i3] + (aToPos[i3] - aFromPos[i3]) * t;
        aFromPos[i3 + 1] = aFromPos[i3 + 1] + (aToPos[i3 + 1] - aFromPos[i3 + 1]) * t;
        aFromPos[i3 + 2] = aFromPos[i3 + 2] + (aToPos[i3 + 2] - aFromPos[i3 + 2]) * t;

        aFromColor[i3] = aFromColor[i3] + (aToColor[i3] - aFromColor[i3]) * t;
        aFromColor[i3 + 1] = aFromColor[i3 + 1] + (aToColor[i3 + 1] - aFromColor[i3 + 1]) * t;
        aFromColor[i3 + 2] = aFromColor[i3 + 2] + (aToColor[i3 + 2] - aFromColor[i3 + 2]) * t;

        const { sizeMult, role } = computeTreePoint(theme, i, count, treeH, treeR, _tmpPos, _tmpCol);
        aToPos[i3] = _tmpPos.x;
        aToPos[i3 + 1] = _tmpPos.y;
        aToPos[i3 + 2] = _tmpPos.z;

        aToColor[i3] = _tmpCol.r;
        aToColor[i3 + 1] = _tmpCol.g;
        aToColor[i3 + 2] = _tmpCol.b;

        aSize[i] = (0.72 + ((i * 37) % 100) / 130) * sizeMult;
        aRole[i] = role;
    }

    geometry.attributes.aFromPos.needsUpdate = true;
    geometry.attributes.aToPos.needsUpdate = true;
    geometry.attributes.aFromColor.needsUpdate = true;
    geometry.attributes.aToColor.needsUpdate = true;
    geometry.attributes.aSize.needsUpdate = true;
    geometry.attributes.aRole.needsUpdate = true;

    themeMix = 0.0;
    triggerSwitchWave();
    targetOpacity = theme.stardustOpacity;
    targetSizeScale = theme.stardustSizeScale;
    scanEnabled = theme.scanWave ? 1.0 : 0.0;
}

export function triggerSwitchWave() {
    switchWave = -14.0;
}

export function updateStardust(dt, mode, audioEnergy = 0) {
    if (!material) return;
    const u = material.uniforms;

    u.uTime.value += dt;
    if (themeMix < 1.0) {
        themeMix = Math.min(1.0, themeMix + dt * 1.15);
    }
    u.uThemeMix.value = themeMix;

    if (switchWave < 18.0) {
        switchWave += dt * 24.0;
    }
    u.uSwitchWave.value = switchWave;

    const targetScatter = (mode === 'SCATTER' || mode === 'FOCUS') ? 1.0 : 0.0;
    const targetHeart = mode === 'HEART' ? 1.0 : 0.0;
    const kMorph = damp(2.6, dt);
    scatterMix = THREE.MathUtils.lerp(scatterMix, targetScatter, kMorph);
    heartMix = THREE.MathUtils.lerp(heartMix, targetHeart, kMorph);

    u.uScatterMix.value = scatterMix;
    u.uHeartMix.value = heartMix;
    u.uOpacity.value = THREE.MathUtils.lerp(u.uOpacity.value, targetOpacity, damp(4.0, dt));
    u.uSizeScale.value = THREE.MathUtils.lerp(u.uSizeScale.value, targetSizeScale * camera.zoom, damp(4.0, dt));
    u.uScanEnabled.value = scanEnabled;
    u.uPartyBoost.value = STATE.partyMode ? 1.0 : 0.0;
    u.uAudioEnergy.value = audioEnergy;
    u.uWind.value = STATE.windBurst;
    u.uPixelRatio.value = renderer ? renderer.getPixelRatio() : 1.0;

    if (STATE.pointer3D.active) {
        u.uPointerPos.value.set(STATE.pointer3D.x, STATE.pointer3D.y, STATE.pointer3D.z);
        u.uPointerActive.value = THREE.MathUtils.lerp(u.uPointerActive.value, 1.0, damp(10, dt));
    } else {
        u.uPointerActive.value = THREE.MathUtils.lerp(u.uPointerActive.value, 0.0, damp(6, dt));
    }
}

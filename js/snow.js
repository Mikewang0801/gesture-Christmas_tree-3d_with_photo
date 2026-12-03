/**
 * 多形态氛围飘落粒子：支持冬雪、落星、樱花瓣、上升萤火与电子光雨。
 * 挂在 scene 上不跟随树旋转，并响应麦克风吹散旋风微扰。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { scene, clock } from './scene.js';
import {
    createSnowflakeTexture,
    createSparkleTexture,
    createPetalTexture,
    createGlowDiscTexture,
} from './utils.js';

const AREA = { x: 100, y: 60, z: 60 };
const RESET_BELOW = -30;
const RESET_TO = 30;

let snowSystem = null;
let snowMaterial = null;
let fallSpeeds = null;
let swayAmounts = null;
let textures = null;
let activeFalling = {
    type: 'sparkle',
    color: 0xffd9eb,
    size: 0.44,
    speedScale: 0.65,
    rise: false,
    opacity: 0.85,
};

export function createSnow(initialTheme) {
    const count = CONFIG.particles.snowCount;
    const positions = new Float32Array(count * 3);
    fallSpeeds = new Float32Array(count);
    swayAmounts = new Float32Array(count);

    for (let i = 0; i < count; i++) {
        positions[i * 3] = THREE.MathUtils.randFloatSpread(AREA.x);
        positions[i * 3 + 1] = THREE.MathUtils.randFloatSpread(AREA.y);
        positions[i * 3 + 2] = THREE.MathUtils.randFloatSpread(AREA.z);

        fallSpeeds[i] = 5 + Math.random() * 10;
        swayAmounts[i] = 0.15 + Math.random() * 0.55;
    }

    textures = {
        snow: createSnowflakeTexture(),
        sparkle: createSparkleTexture(),
        petal: createPetalTexture(),
        firefly: createGlowDiscTexture(),
        rain: createGlowDiscTexture(),
    };

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

    snowMaterial = new THREE.PointsMaterial({
        color: 0xffffff,
        size: 0.42,
        map: textures.sparkle,
        transparent: true,
        opacity: 0.85,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    snowSystem = new THREE.Points(geometry, snowMaterial);
    snowSystem.frustumCulled = false;
    scene.add(snowSystem);

    if (initialTheme) {
        applySnowTheme(initialTheme);
    }
}

export function applySnowTheme(theme) {
    if (!snowMaterial || !theme?.falling) return;
    activeFalling = theme.falling;
    snowMaterial.color.setHex(activeFalling.color);
    snowMaterial.size = activeFalling.size;
    snowMaterial.opacity = activeFalling.opacity;
    snowMaterial.map = textures[activeFalling.type] || textures.snow;
    snowMaterial.needsUpdate = true;
}

export function updateSnow(dt, windBurst = 0) {
    if (!snowSystem) return;

    const positions = snowSystem.geometry.attributes.position.array;
    const t = clock.elapsedTime;
    const dir = activeFalling.rise ? 1 : -1;
    const speedScale = activeFalling.speedScale || 1;
    const isRain = activeFalling.type === 'rain';

    for (let i = 0; i < CONFIG.particles.snowCount; i++) {
        const i3 = i * 3;
        positions[i3 + 1] += dir * fallSpeeds[i] * speedScale * dt;

        if (!isRain) {
            positions[i3] += Math.sin(t * 2 + i) * swayAmounts[i] * dt;
        }

        // 吹气 / 脉冲旋风扰动
        if (windBurst > 0.01) {
            positions[i3] += Math.cos(i + t * 4) * windBurst * 16 * dt;
            positions[i3 + 1] += windBurst * 8 * dt;
            positions[i3 + 2] += Math.sin(i + t * 4) * windBurst * 10 * dt;
        }

        if (!activeFalling.rise && positions[i3 + 1] < RESET_BELOW) {
            positions[i3] = THREE.MathUtils.randFloatSpread(AREA.x);
            positions[i3 + 1] = RESET_TO;
            positions[i3 + 2] = THREE.MathUtils.randFloatSpread(AREA.z);
        } else if (activeFalling.rise && positions[i3 + 1] > RESET_TO) {
            positions[i3] = THREE.MathUtils.randFloatSpread(AREA.x);
            positions[i3 + 1] = RESET_BELOW;
            positions[i3 + 2] = THREE.MathUtils.randFloatSpread(AREA.z);
        }
    }

    snowSystem.geometry.attributes.position.needsUpdate = true;
}

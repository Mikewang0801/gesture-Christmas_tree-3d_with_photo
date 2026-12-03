/**
 * 粒子彩蛋特效系统：
 * - 3D 彩色烟花 (spawnFireworks)
 * - 夜空划过流星雨 (spawnMeteorShower)
 * - 鼠标 / 食指魔法星尘拖尾池 (emitTrailPoint)
 * - 树顶星辰许愿瀑布 (triggerStarWish)
 * - 全屏极光扫描脉冲波 (triggerAuroraPulse)
 */
import * as THREE from 'three';
import { scene } from './scene.js';
import { createGlowDiscTexture, createSparkleTexture } from './utils.js';

let glowTex = null;
let sparkleTex = null;

// 瞬态粒子爆发列表（烟花 / 流星 / 许愿瀑布 / 极光环）
const bursts = [];

// 光标 / 食指魔法星轨固定容量池（避免高频创建销毁 BufferGeometry）
const TRAIL_MAX = 320;
let trailPoints = null;
let trailGeo = null;
let trailPositions = null;
let trailColors = null;
let trailLives = null;
let trailVelocities = null;
let trailCursor = 0;

const _tmpColor = new THREE.Color();

export function initEffects() {
    glowTex = createGlowDiscTexture();
    sparkleTex = createSparkleTexture();

    trailPositions = new Float32Array(TRAIL_MAX * 3);
    trailColors = new Float32Array(TRAIL_MAX * 3);
    trailLives = new Float32Array(TRAIL_MAX);
    trailVelocities = new Float32Array(TRAIL_MAX * 3);

    for (let i = 0; i < TRAIL_MAX; i++) {
        trailPositions[i * 3 + 1] = -999;
    }

    trailGeo = new THREE.BufferGeometry();
    trailGeo.setAttribute('position', new THREE.BufferAttribute(trailPositions, 3));
    trailGeo.setAttribute('color', new THREE.BufferAttribute(trailColors, 3));

    const trailMat = new THREE.PointsMaterial({
        size: 0.72,
        map: sparkleTex,
        vertexColors: true,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    trailPoints = new THREE.Points(trailGeo, trailMat);
    trailPoints.frustumCulled = false;
    scene.add(trailPoints);
}

/** 发射魔法星轨微粒（鼠标滑过或食指隔空划动时调用）。 */
export function emitTrailPoint(worldPos, colorHex = 0xf6b8d6, count = 2) {
    if (!trailGeo) return;
    _tmpColor.setHex(colorHex);

    for (let n = 0; n < count; n++) {
        const idx = trailCursor;
        trailCursor = (trailCursor + 1) % TRAIL_MAX;
        const i3 = idx * 3;

        trailPositions[i3] = worldPos.x + (Math.random() - 0.5) * 0.45;
        trailPositions[i3 + 1] = worldPos.y + (Math.random() - 0.5) * 0.45;
        trailPositions[i3 + 2] = worldPos.z + (Math.random() - 0.5) * 0.45;

        trailVelocities[i3] = (Math.random() - 0.5) * 1.4;
        trailVelocities[i3 + 1] = 0.5 + Math.random() * 1.4;
        trailVelocities[i3 + 2] = (Math.random() - 0.5) * 1.4;

        trailColors[i3] = _tmpColor.r;
        trailColors[i3 + 1] = _tmpColor.g;
        trailColors[i3 + 2] = _tmpColor.b;
        trailLives[idx] = 1.0;
    }

    trailGeo.attributes.position.needsUpdate = true;
    trailGeo.attributes.color.needsUpdate = true;
}

/** 在圣诞树左右高空绽放多朵 3D 粒子烟花。 */
export function spawnFireworks(colors = [0xffd966, 0xf9b4d4, 0x7ce8ff], burstCount = 4) {
    if (!sparkleTex) return;
    for (let b = 0; b < burstCount; b++) {
        const side = b % 2 === 0 ? 1 : -1;
        const origin = new THREE.Vector3(
            side * (3.5 + Math.random() * 6.5),
            5.5 + Math.random() * 9.5,
            -4 + Math.random() * 8
        );
        const colorHex = colors[b % colors.length];
        createFireworkBurst(origin, colorHex, 140);
    }
}

function createFireworkBurst(origin, colorHex, count) {
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const baseCol = new THREE.Color(colorHex);
    const altCol = new THREE.Color(0xffffff);

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        positions[i3] = origin.x;
        positions[i3 + 1] = origin.y;
        positions[i3 + 2] = origin.z;

        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        const speed = 5.5 + Math.random() * 8.5;

        velocities[i3] = speed * Math.sin(phi) * Math.cos(theta);
        velocities[i3 + 1] = speed * Math.sin(phi) * Math.sin(theta);
        velocities[i3 + 2] = speed * Math.cos(phi);

        const c = _tmpColor.copy(baseCol).lerp(altCol, Math.random() * 0.35).multiplyScalar(1.45);
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
        size: 2.35,
        map: sparkleTex,
        vertexColors: true,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);

    bursts.push({
        kind: 'firework',
        points,
        geo,
        mat,
        positions,
        velocities,
        count,
        life: 2.8,
        maxLife: 2.8,
    });
}

/** 夜空划过带尾迹的流星雨。 */
export function spawnMeteorShower(colorHex = 0xfff0f7, count = 6) {
    if (!sparkleTex) return;
    for (let m = 0; m < count; m++) {
        const tailLen = 12;
        const positions = new Float32Array(tailLen * 3);
        const colors = new Float32Array(tailLen * 3);

        const start = new THREE.Vector3(
            -26 + Math.random() * 38,
            18 + Math.random() * 14,
            -28 + Math.random() * 14
        );
        const vel = new THREE.Vector3(
            24 + Math.random() * 14,
            -(14 + Math.random() * 10),
            2 + Math.random() * 4
        );

        _tmpColor.setHex(colorHex);
        for (let i = 0; i < tailLen; i++) {
            const fade = 1 - i / tailLen;
            positions[i * 3] = start.x;
            positions[i * 3 + 1] = start.y;
            positions[i * 3 + 2] = start.z;
            colors[i * 3] = _tmpColor.r * fade;
            colors[i * 3 + 1] = _tmpColor.g * fade;
            colors[i * 3 + 2] = _tmpColor.b * fade;
        }

        const geo = new THREE.BufferGeometry();
        geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

        const mat = new THREE.PointsMaterial({
            size: 1.65,
            map: sparkleTex,
            vertexColors: true,
            transparent: true,
            opacity: 1.0,
            blending: THREE.AdditiveBlending,
            depthWrite: false,
        });

        const points = new THREE.Points(geo, mat);
        points.frustumCulled = false;
        scene.add(points);

        bursts.push({
            kind: 'meteor',
            points,
            geo,
            mat,
            positions,
            head: start,
            vel,
            tailLen,
            delay: m * 0.14,
            life: 1.15,
            maxLife: 1.15,
        });
    }
}

/** 树顶星辰许愿瀑布 + 流星雨。 */
export function triggerStarWish(colorHex = 0xffd9eb) {
    if (!sparkleTex) return;
    const count = 130;
    const positions = new Float32Array(count * 3);
    const velocities = new Float32Array(count * 3);
    const colors = new Float32Array(count * 3);

    const base = new THREE.Color(colorHex);
    const gold = new THREE.Color(0xfff4d2);

    for (let i = 0; i < count; i++) {
        const i3 = i * 3;
        positions[i3] = (Math.random() - 0.5) * 0.8;
        positions[i3 + 1] = 13.4 + (Math.random() - 0.5) * 0.6;
        positions[i3 + 2] = (Math.random() - 0.5) * 0.8;

        const angle = Math.random() * Math.PI * 2;
        const speed = 2.2 + Math.random() * 5.2;
        velocities[i3] = Math.cos(angle) * speed;
        velocities[i3 + 1] = 1.5 + Math.random() * 4.5;
        velocities[i3 + 2] = Math.sin(angle) * speed;

        const c = _tmpColor.copy(base).lerp(gold, Math.random() * 0.5);
        colors[i3] = c.r;
        colors[i3 + 1] = c.g;
        colors[i3 + 2] = c.b;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));

    const mat = new THREE.PointsMaterial({
        size: 1.45,
        map: sparkleTex,
        vertexColors: true,
        transparent: true,
        opacity: 1.0,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);

    bursts.push({
        kind: 'firework',
        points,
        geo,
        mat,
        positions,
        velocities,
        count,
        life: 1.9,
        maxLife: 1.9,
    });

    spawnMeteorShower(colorHex, 5);
}

/** 从树底扫过树顶的极光光环脉冲。 */
export function triggerAuroraPulse(colorHex = 0x7ce8ff) {
    if (!glowTex) return;
    const count = 96;
    const positions = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
        const a = (i / count) * Math.PI * 2;
        positions[i * 3] = Math.cos(a) * 9.5;
        positions[i * 3 + 1] = -12;
        positions[i * 3 + 2] = Math.sin(a) * 9.5;
    }

    const geo = new THREE.BufferGeometry();
    geo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    const mat = new THREE.PointsMaterial({
        size: 0.9,
        map: glowTex,
        color: colorHex,
        transparent: true,
        opacity: 0.95,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });

    const points = new THREE.Points(geo, mat);
    points.frustumCulled = false;
    scene.add(points);

    bursts.push({
        kind: 'aurora',
        points,
        geo,
        mat,
        positions,
        count,
        y: -12,
        life: 1.15,
        maxLife: 1.15,
    });
}

export function updateEffects(dt) {
    // 1. 更新星轨池
    if (trailGeo) {
        let dirty = false;
        for (let i = 0; i < TRAIL_MAX; i++) {
            if (trailLives[i] <= 0) continue;
            dirty = true;
            trailLives[i] = Math.max(0, trailLives[i] - dt * 1.45);
            const i3 = i * 3;

            trailPositions[i3] += trailVelocities[i3] * dt;
            trailPositions[i3 + 1] += trailVelocities[i3 + 1] * dt;
            trailPositions[i3 + 2] += trailVelocities[i3 + 2] * dt;

            const fade = Math.max(0, 1 - dt * 1.6);
            trailColors[i3] *= fade;
            trailColors[i3 + 1] *= fade;
            trailColors[i3 + 2] *= fade;

            if (trailLives[i] <= 0) {
                trailPositions[i3 + 1] = -999;
            }
        }
        if (dirty) {
            trailGeo.attributes.position.needsUpdate = true;
            trailGeo.attributes.color.needsUpdate = true;
        }
    }

    // 2. 更新瞬态爆发特效
    for (let i = bursts.length - 1; i >= 0; i--) {
        const b = bursts[i];

        if (b.kind === 'meteor' && b.delay > 0) {
            b.delay -= dt;
            continue;
        }

        b.life -= dt;
        if (b.life <= 0) {
            scene.remove(b.points);
            b.geo.dispose();
            b.mat.dispose();
            bursts.splice(i, 1);
            continue;
        }

        const progress = b.life / b.maxLife;

        if (b.kind === 'firework') {
            const drag = Math.exp(-2.1 * dt);
            for (let k = 0; k < b.count; k++) {
                const k3 = k * 3;
                b.velocities[k3] *= drag;
                b.velocities[k3 + 1] = (b.velocities[k3 + 1] - 2.3 * dt) * drag;
                b.velocities[k3 + 2] *= drag;

                b.positions[k3] += b.velocities[k3] * dt;
                b.positions[k3 + 1] += b.velocities[k3 + 1] * dt;
                b.positions[k3 + 2] += b.velocities[k3 + 2] * dt;
            }
            b.geo.attributes.position.needsUpdate = true;
            b.mat.opacity = Math.pow(progress, 0.85);
        } else if (b.kind === 'meteor') {
            b.head.addScaledVector(b.vel, dt);
            for (let t = b.tailLen - 1; t >= 1; t--) {
                b.positions[t * 3] = b.positions[(t - 1) * 3];
                b.positions[t * 3 + 1] = b.positions[(t - 1) * 3 + 1];
                b.positions[t * 3 + 2] = b.positions[(t - 1) * 3 + 2];
            }
            b.positions[0] = b.head.x;
            b.positions[1] = b.head.y;
            b.positions[2] = b.head.z;
            b.geo.attributes.position.needsUpdate = true;
            b.mat.opacity = Math.min(1, progress * 1.4);
        } else if (b.kind === 'aurora') {
            b.y += 24 * dt;
            const norm = Math.max(0, Math.min(1, (b.y + 12) / 26));
            const r = Math.max(1.2, (1.0 - norm) * 10.5 + 1.8);
            for (let k = 0; k < b.count; k++) {
                const a = (k / b.count) * Math.PI * 2 + b.y * 0.12;
                b.positions[k * 3] = Math.cos(a) * r;
                b.positions[k * 3 + 1] = b.y + Math.sin(a * 4) * 0.4;
                b.positions[k * 3 + 2] = Math.sin(a) * r;
            }
            b.geo.attributes.position.needsUpdate = true;
            b.mat.opacity = Math.sin(progress * Math.PI);
        }
    }
}

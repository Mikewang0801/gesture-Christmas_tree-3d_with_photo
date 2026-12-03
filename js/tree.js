/**
 * 树身：实体装饰物（InstancedMesh）、多形态树顶装饰与星光晕环、悬浮尘埃。
 * 支持根据当前风格动态切换材质色系、装饰物显隐比例以及树顶造型。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, camera, clock } from './scene.js';
import { Particle, particleSystem, registerInstancedMesh } from './particle.js';
import { createCaneTexture, createGlowDiscTexture, damp } from './utils.js';

let topperGroup = null;
let topperMaterial = null;
let topperGlowSprite = null;
let topperMeshes = {};
let activeTopperKey = 'star';

let ornamentMats = null;
let dustMaterial = null;
let currentOrnamentVisibility = 0;

export function getOrnamentVisibility() {
    return currentOrnamentVisibility;
}

export function getTopperGroup() {
    return topperGroup;
}

export function createTree(initialTheme) {
    const caneCurve = new THREE.CatmullRomCurve3([
        new THREE.Vector3(0, -0.5, 0),
        new THREE.Vector3(0, 0.3, 0),
        new THREE.Vector3(0.1, 0.5, 0),
        new THREE.Vector3(0.3, 0.4, 0),
    ]);

    const geo = {
        sphere: new THREE.SphereGeometry(0.5, 28, 28),
        box: new THREE.BoxGeometry(0.55, 0.55, 0.55),
        cane: new THREE.TubeGeometry(caneCurve, 16, 0.08, 8, false),
    };

    const pal = initialTheme.ornamentPalette;
    ornamentMats = {
        gold: new THREE.MeshStandardMaterial({
            color: pal.gold,
            metalness: 1.0,
            roughness: 0.12,
            envMapIntensity: 2.0,
            emissive: pal.gold,
            emissiveIntensity: 0.2,
        }),
        green: new THREE.MeshStandardMaterial({
            color: pal.box,
            metalness: 0.25,
            roughness: 0.72,
            emissive: pal.box,
            emissiveIntensity: 0.18,
        }),
        red: new THREE.MeshPhysicalMaterial({
            color: pal.red,
            metalness: 0.3,
            roughness: 0.2,
            clearcoat: 1.0,
            emissive: pal.red,
            emissiveIntensity: 0.22,
        }),
        cane: new THREE.MeshStandardMaterial({ map: createCaneTexture(), roughness: 0.4 }),
    };

    const kinds = [
        { type: 'BOX',         geo: geo.box,    mat: ornamentMats.green, weight: 0.40 },
        { type: 'GOLD_BOX',    geo: geo.box,    mat: ornamentMats.gold,  weight: 0.30 },
        { type: 'GOLD_SPHERE', geo: geo.sphere, mat: ornamentMats.gold,  weight: 0.22 },
        { type: 'RED',         geo: geo.sphere, mat: ornamentMats.red,   weight: 0.05 },
        { type: 'CANE',        geo: geo.cane,   mat: ornamentMats.cane,  weight: 0.03 },
    ];

    const assignments = rollKinds(kinds, CONFIG.particles.count);
    currentOrnamentVisibility = initialTheme.ornamentVisibility;

    kinds.forEach((kind, k) => {
        const total = assignments[k];
        if (!total) return;

        const instanced = makeInstancedMesh(kind.geo, kind.mat, total);
        for (let i = 0; i < total; i++) {
            const holder = new THREE.Object3D();
            const baseS = 0.4 + Math.random() * 0.5;
            holder.scale.setScalar(baseS);
            holder.rotation.set(Math.random() * 6, Math.random() * 6, Math.random() * 6);
            const p = new Particle(holder, kind.type, false, { mesh: instanced, index: i });
            // 启动时按初始风格设置缩放，避免纯星尘风格先闪烁一帧大方块
            if (currentOrnamentVisibility <= 0.001) {
                holder.scale.setScalar(0);
                holder.updateMatrix();
                instanced.setMatrixAt(i, holder.matrix);
            }
            particleSystem.push(p);
        }
        instanced.instanceMatrix.needsUpdate = true;
    });

    topperGroup = createTopperGroup(initialTheme);
    mainGroup.add(topperGroup);
}

function rollKinds(kinds, total) {
    const counts = new Array(kinds.length).fill(0);
    for (let i = 0; i < total; i++) {
        let r = Math.random();
        let k = 0;
        while (k < kinds.length - 1 && (r -= kinds[k].weight) >= 0) k++;
        counts[k]++;
    }
    return counts;
}

function makeInstancedMesh(geometry, material, count) {
    const mesh = new THREE.InstancedMesh(geometry, material, count);
    mesh.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
    mesh.frustumCulled = false;
    mainGroup.add(mesh);
    return registerInstancedMesh(mesh);
}

/** 根据风格切换实体装饰颜色、显隐比例、金尘色调与树顶造型。 */
export function applyTreeTheme(theme) {
    currentOrnamentVisibility = theme.ornamentVisibility;

    if (ornamentMats && theme.ornamentPalette) {
        const pal = theme.ornamentPalette;
        ornamentMats.gold.color.setHex(pal.gold);
        ornamentMats.gold.emissive.setHex(pal.gold);
        ornamentMats.green.color.setHex(pal.box);
        ornamentMats.green.emissive.setHex(pal.box);
        ornamentMats.red.color.setHex(pal.red);
        ornamentMats.red.emissive.setHex(pal.red);
    }

    if (dustMaterial) {
        dustMaterial.color.setHex(theme.paletteColors[0] || 0xffeebb);
    }

    if (topperMaterial) {
        topperMaterial.color.setHex(theme.topperColor);
        topperMaterial.emissive.setHex(theme.topperEmissive);
    }
    if (topperGlowSprite) {
        topperGlowSprite.material.color.setHex(theme.topperEmissive);
    }

    activeTopperKey = theme.topper || 'star';
    for (const [key, mesh] of Object.entries(topperMeshes)) {
        mesh.visible = key === activeTopperKey;
    }
}

export function updateStar(dt, mode, audioEnergy = 0) {
    if (!topperGroup) return;

    const showTopper = mode === 'TREE';
    const pulseScale = showTopper ? (1.0 + audioEnergy * 0.22 + (STATE.partyMode ? 0.08 * Math.sin(clock.elapsedTime * 5) : 0)) : 0.001;
    const s = THREE.MathUtils.lerp(topperGroup.scale.x, pulseScale, damp(6, dt));
    topperGroup.scale.setScalar(s);
    topperGroup.visible = s > 0.02;

    if (activeTopperKey === 'snowflake' || activeTopperKey === 'diamond') {
        topperGroup.rotation.set(0, clock.elapsedTime * 0.9, 0);
    } else {
        topperGroup.lookAt(camera.position);
    }

    if (topperMaterial) {
        topperMaterial.emissiveIntensity = 0.85 + 0.32 * Math.sin(clock.elapsedTime * 1.8) + audioEnergy * 0.65;
    }
    if (topperGlowSprite) {
        const gs = 6.2 + 0.8 * Math.sin(clock.elapsedTime * 1.8) + audioEnergy * 2.4;
        topperGlowSprite.scale.set(gs, gs, 1);
    }
}

function createTopperGroup(initialTheme) {
    const group = new THREE.Group();
    group.position.set(0, CONFIG.particles.treeHeight / 2 + 1.35, 0);
    group.userData.isTopper = true;

    topperMaterial = new THREE.MeshStandardMaterial({
        color: initialTheme.topperColor,
        emissive: initialTheme.topperEmissive,
        emissiveIntensity: 0.95,
        metalness: 0.85,
        roughness: 0.12,
    });

    // 柔光晕圈 Sprite
    const glowMat = new THREE.SpriteMaterial({
        map: createGlowDiscTexture(),
        color: initialTheme.topperEmissive,
        transparent: true,
        opacity: 0.36,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
    });
    topperGlowSprite = new THREE.Sprite(glowMat);
    topperGlowSprite.scale.set(6.2, 6.2, 1);
    topperGlowSprite.userData.isTopper = true;
    group.add(topperGlowSprite);

    topperMeshes = {
        star: buildStarMesh(topperMaterial),
        heart: buildHeartMesh(topperMaterial),
        snowflake: buildSnowflakeMesh(topperMaterial),
        diamond: buildDiamondMesh(topperMaterial),
        moon: buildMoonMesh(topperMaterial),
    };

    activeTopperKey = initialTheme.topper || 'star';
    for (const [key, mesh] of Object.entries(topperMeshes)) {
        mesh.visible = key === activeTopperKey;
        mesh.userData.isTopper = true;
        mesh.traverse((child) => { child.userData.isTopper = true; });
        group.add(mesh);
    }

    return group;
}

function buildStarMesh(mat) {
    const shape = new THREE.Shape();
    const points = 5;
    const outerR = 1.45;
    const innerR = 0.65;
    for (let i = 0; i < points * 2; i++) {
        const a = (i * Math.PI) / points + Math.PI / 2;
        const r = i % 2 === 0 ? outerR : innerR;
        const x = Math.cos(a) * r;
        const y = Math.sin(a) * r;
        if (i === 0) shape.moveTo(x, y);
        else shape.lineTo(x, y);
    }
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.36, bevelEnabled: true, bevelThickness: 0.1, bevelSize: 0.09, bevelSegments: 2,
    });
    geo.center();
    return new THREE.Mesh(geo, mat);
}

function buildHeartMesh(mat) {
    const shape = new THREE.Shape();
    shape.moveTo(0, -0.95);
    shape.bezierCurveTo(1.5, -0.1, 1.55, 1.25, 0.72, 1.25);
    shape.bezierCurveTo(0.25, 1.25, 0.04, 0.85, 0, 0.58);
    shape.bezierCurveTo(-0.04, 0.85, -0.25, 1.25, -0.72, 1.25);
    shape.bezierCurveTo(-1.55, 1.25, -1.5, -0.1, 0, -0.95);
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.35, bevelEnabled: true, bevelThickness: 0.12, bevelSize: 0.1, bevelSegments: 2,
    });
    geo.center();
    return new THREE.Mesh(geo, mat);
}

function buildSnowflakeMesh(mat) {
    const g = new THREE.Group();
    const armGeo = new THREE.BoxGeometry(0.16, 2.7, 0.16);
    const tipGeo = new THREE.BoxGeometry(0.12, 0.65, 0.12);
    for (let i = 0; i < 3; i++) {
        const arm = new THREE.Mesh(armGeo, mat);
        arm.rotation.z = (i * Math.PI) / 3;
        g.add(arm);
    }
    for (let i = 0; i < 6; i++) {
        const angle = (i * Math.PI) / 3;
        for (const side of [-1, 1]) {
            const twig = new THREE.Mesh(tipGeo, mat);
            twig.position.set(Math.sin(-angle) * 0.85, Math.cos(-angle) * 0.85, 0);
            twig.rotation.z = angle + side * 0.75;
            g.add(twig);
        }
    }
    return g;
}

function buildDiamondMesh(mat) {
    const geo = new THREE.OctahedronGeometry(1.38, 0);
    geo.scale(0.85, 1.22, 0.85);
    return new THREE.Mesh(geo, mat);
}

function buildMoonMesh(mat) {
    const shape = new THREE.Shape();
    shape.absarc(0, 0, 1.35, 0.35 * Math.PI, 1.65 * Math.PI, false);
    shape.absarc(0.48, 0.1, 1.08, 1.55 * Math.PI, 0.45 * Math.PI, true);
    shape.closePath();
    const geo = new THREE.ExtrudeGeometry(shape, {
        depth: 0.3, bevelEnabled: true, bevelThickness: 0.08, bevelSize: 0.07, bevelSegments: 2,
    });
    geo.center();
    const moon = new THREE.Mesh(geo, mat);
    const miniStar = buildStarMesh(mat);
    miniStar.scale.setScalar(0.32);
    miniStar.position.set(0.75, 0.35, 0);
    const g = new THREE.Group();
    g.add(moon, miniStar);
    return g;
}

/** 悬浮的尘埃粒子，在「散开」「聚焦」「爱心」状态下显现。 */
export function createDust(initialTheme) {
    const count = CONFIG.particles.dustCount;
    if (!count) return;

    const geometry = new THREE.TetrahedronGeometry(0.08, 0);
    dustMaterial = new THREE.MeshBasicMaterial({
        color: initialTheme.paletteColors[0] || 0xffeebb,
        transparent: true,
        opacity: 0.8,
    });
    const instanced = makeInstancedMesh(geometry, dustMaterial, count);

    for (let i = 0; i < count; i++) {
        const holder = new THREE.Object3D();
        holder.scale.setScalar(0.5 + Math.random());
        particleSystem.push(new Particle(holder, 'DUST', true, { mesh: instanced, index: i }));
    }
}

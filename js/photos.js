/**
 * 照片：加载、拍立得画框、沿树身螺旋排布，以及点击/按键聚焦切图。
 */
import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { createPlaceholderTexture } from './utils.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));

export const photoMeshGroup = new THREE.Group();
const textureLoader = new THREE.TextureLoader();

const FRAME_GEO = new THREE.BoxGeometry(1.4, 1.4, 0.05);
const FRAME_MAT = new THREE.MeshStandardMaterial({
    color: CONFIG.colors.champagneGold,
    metalness: 0.78,
    roughness: 0.24,
});

let layoutQueued = false;
let currentAccentCss = '#f6b8d6';
let placeholderCounter = 0;

export function initPhotos(initialTheme) {
    mainGroup.add(photoMeshGroup);
    if (initialTheme) {
        applyPhotoTheme(initialTheme);
    }
}

export function applyPhotoTheme(theme) {
    FRAME_MAT.color.setHex(theme.frameColor);
    currentAccentCss = theme.cssAccent;
}

export function photoCount() {
    return photoMeshGroup.children.length;
}

export function getPhotos() {
    return particleSystem.filter((p) => p.type === 'PHOTO');
}

export function focusPhotoByMesh(mesh) {
    const photos = getPhotos();
    const idx = photos.findIndex((p) => p.mesh === mesh);
    if (idx < 0) return false;
    STATE.mode = 'FOCUS';
    STATE.focusTarget = mesh;
    STATE.focusIndex = idx;
    return true;
}

export function focusRandomPhoto() {
    const photos = getPhotos();
    if (!photos.length) return null;
    if (photos.length === 1) {
        STATE.focusIndex = 0;
        STATE.focusTarget = photos[0].mesh;
        return STATE.focusTarget;
    }
    let idx = Math.floor(Math.random() * photos.length);
    if (photos[idx].mesh === STATE.focusTarget) {
        idx = (idx + 1) % photos.length;
    }
    STATE.focusIndex = idx;
    STATE.focusTarget = photos[idx].mesh;
    return STATE.focusTarget;
}

export function focusPhotoByStep(delta = 1) {
    const photos = getPhotos();
    if (!photos.length) return null;
    const base = STATE.focusIndex >= 0 ? STATE.focusIndex : 0;
    const nextIdx = (base + delta + photos.length) % photos.length;
    STATE.mode = 'FOCUS';
    STATE.focusIndex = nextIdx;
    STATE.focusTarget = photos[nextIdx].mesh;
    return STATE.focusTarget;
}

export async function loadInitialPhotos() {
    const local = await readManifest();

    if (local.length) {
        await Promise.all(local.map((name) => loadPhoto(`./images/${name}`)));
    } else {
        await Promise.all(CONFIG.preload.fallbackImages.map((url) => loadPhoto(url)));
    }

    if (photoCount() === 0) {
        console.info('[tree] 未加载到照片，已自动生成中文占位拍立得。');
        for (let i = 0; i < CONFIG.photos.placeholderCount; i++) {
            addPhotoToScene(createPlaceholderTexture(placeholderCounter++, currentAccentCss), true);
        }
    }
}

async function readManifest() {
    try {
        const res = await fetch(CONFIG.preload.manifest, { cache: 'no-cache' });
        if (!res.ok) return [];
        const list = await res.json();
        return Array.isArray(list) ? list.filter((n) => typeof n === 'string') : [];
    } catch {
        return [];
    }
}

function loadPhoto(url) {
    return new Promise((resolve) => {
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture);
                resolve(true);
            },
            undefined,
            () => {
                console.warn(`[tree] 照片加载失败：${url}`);
                resolve(false);
            }
        );
    });
}

export function addPhotoToScene(texture, isPlaceholder = false) {
    if (photoCount() >= CONFIG.photos.maxCount) {
        texture.dispose();
        return false;
    }

    let width = 1.2;
    let height = 1.2;
    if (texture.image) {
        const aspect = texture.image.width / texture.image.height;
        if (aspect > 1) height = width / aspect;
        else width = height * aspect;
    }

    const frame = new THREE.Mesh(FRAME_GEO, FRAME_MAT);
    frame.scale.set(width / 1.2, height / 1.2, 1);

    const photo = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );
    photo.position.z = 0.04;

    const group = new THREE.Group();
    group.add(frame, photo);
    group.scale.setScalar(0.8);
    group.userData.isPhoto = true;
    group.userData.isPlaceholder = isPlaceholder;
    frame.userData.photoGroup = group;
    photo.userData.photoGroup = group;

    photoMeshGroup.add(group);
    particleSystem.push(new Particle(group, 'PHOTO'));

    queueLayout();
    return true;
}

/** 用户上传第一批真照片时，自动清理内置占位图，保证只展示用户的回忆。 */
function removePlaceholdersIfNeeded() {
    for (let i = particleSystem.length - 1; i >= 0; i--) {
        const p = particleSystem[i];
        if (p.type === 'PHOTO' && p.mesh.userData.isPlaceholder) {
            photoMeshGroup.remove(p.mesh);
            particleSystem.splice(i, 1);
            if (STATE.focusTarget === p.mesh) {
                STATE.focusTarget = null;
                STATE.focusIndex = -1;
            }
        }
    }
}

function queueLayout() {
    if (layoutQueued) return;
    layoutQueued = true;
    queueMicrotask(() => {
        layoutQueued = false;
        updatePhotoLayout();
    });
}

export function updatePhotoLayout() {
    const photos = getPhotos();
    if (!photos.length) return;

    const fullH = CONFIG.particles.treeHeight;
    const h = fullH * 0.9;
    const stepY = h / photos.length;

    photos.forEach((p, i) => {
        const y = -h / 2 + stepY * i + stepY / 2;
        const normalizedH = (y + fullH / 2) / fullH;

        const r = Math.max(CONFIG.particles.treeRadius * (1.0 - normalizedH), 1.0) + 3.0;
        const angle = normalizedH * Math.PI * 2 * CONFIG.photos.loops + i * GOLDEN_ANGLE;

        p.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    });
}

export function handleImageUpload(event, onDone) {
    const files = Array.from(event.target.files || []).filter((f) => f.type.startsWith('image/'));
    event.target.value = '';

    if (!files.length) return;

    removePlaceholdersIfNeeded();

    const room = CONFIG.photos.maxCount - photoCount();
    if (room <= 0) {
        onDone?.(0, true);
        return;
    }

    const targets = files.slice(0, room);
    let loaded = 0;
    let settled = 0;

    targets.forEach((file) => {
        const url = URL.createObjectURL(file);
        textureLoader.load(
            url,
            (texture) => {
                texture.colorSpace = THREE.SRGBColorSpace;
                addPhotoToScene(texture, false);
                URL.revokeObjectURL(url);
                loaded++;
                if (++settled === targets.length) onDone?.(loaded, files.length > room);
            },
            undefined,
            () => {
                console.warn(`[tree] 无法读取 ${file.name}`);
                URL.revokeObjectURL(url);
                if (++settled === targets.length) onDone?.(loaded, files.length > room);
            }
        );
    });
}

import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup } from './scene.js';
import { Particle, particleSystem } from './particle.js';
import { createPlaceholderTexture } from './utils.js';

const GOLDEN_ANGLE = Math.PI * (3 - Math.sqrt(5));
const FRAME_GEO = new THREE.BoxGeometry(1.4, 1.4, 0.05);
const FRAME_MAT = new THREE.MeshStandardMaterial({ metalness: 0.65, roughness: 0.3 });
const THUMB_SIZE = 256;
const DETAIL_SIZE = 1200;

export const photoMeshGroup = new THREE.Group();
const entries = [];
const mounted = new Map();
const memorialSelection = new Set();
let samples = [];
let page = 0;
let pageAge = 0;
let importQueue = Promise.resolve();
let detailMesh = null;
let detailTexture = null;

export function initPhotos(theme) {
    mainGroup.add(photoMeshGroup);
    applyPhotoTheme(theme);
    samples = Array.from({ length: CONFIG.photos.placeholderCount }, (_, index) => {
        const texture = createPlaceholderTexture(index, theme.cssAccent);
        const thumb = texture.image;
        texture.dispose();
        return { thumb };
    });
    renderPhotoPage();
}

export function applyPhotoTheme(theme) {
    FRAME_MAT.color.setHex(theme.frameColor);
}

export function getAlbumPhotos() {
    return entries.slice();
}

function activePhotos() {
    return entries.length ? entries : samples;
}

export function getPhotoPage() {
    const count = entries.length;
    const visible = CONFIG.photos.visibleCount;
    return { page, count, visible, pages: Math.max(1, Math.ceil(count / visible)) };
}

export function setPhotoPage(index) {
    const { pages } = getPhotoPage();
    page = ((index % pages) + pages) % pages;
    renderPhotoPage();
}

export function updatePhotoRotation(dt) {
    if (STATE.mode !== 'TREE' || STATE.userControllingCamera || getPhotoPage().pages < 2) {
        pageAge = 0;
        return;
    }
    pageAge += dt;
    if (pageAge >= CONFIG.photos.rotateSeconds) setPhotoPage(page + 1);
}

function renderPhotoPage() {
    const { pages, visible } = getPhotoPage();
    page = Math.min(page, pages - 1);
    pageAge = 0;
    const shown = activePhotos().slice(page * visible, (page + 1) * visible);
    for (const [entry, particle] of mounted) {
        if (shown.includes(entry)) continue;
        const mesh = particle.mesh;
        if (STATE.focusTarget === mesh) {
            STATE.focusTarget = null;
            STATE.mode = 'TREE';
        }
        photoMeshGroup.remove(mesh);
        particleSystem.splice(particleSystem.indexOf(particle), 1);
        const photo = mesh.children[1];
        photo.geometry.dispose();
        mesh.userData.thumbTexture.dispose();
        photo.material.dispose();
        mounted.delete(entry);
    }

    const height = CONFIG.particles.treeHeight;
    const photoHeight = height * 0.9;
    shown.forEach((entry, index) => {
        const existing = mounted.get(entry);
        const particle = existing || mountPhoto(entry);
        const y = photoHeight * ((index + 0.5) / shown.length - 0.5);
        const level = (y + height / 2) / height;
        const radius = Math.max(CONFIG.particles.treeRadius * (1 - level), 1) + 2.1;
        const angle = level * Math.PI * 2 * CONFIG.photos.loops + index * GOLDEN_ANGLE;
        particle.posTree.set(Math.cos(angle) * radius, y, Math.sin(angle) * radius);
        if (!existing && STATE.mode === 'TREE') {
            particle.mesh.position.copy(particle.posTree);
            particle.mesh.scale.setScalar(0.12);
        }
    });
    document.dispatchEvent(new Event('photoschange'));
}

function makeTexture(canvas) {
    const texture = new THREE.CanvasTexture(canvas);
    texture.colorSpace = THREE.SRGBColorSpace;
    return texture;
}

function mountPhoto(entry) {
    const texture = makeTexture(entry.thumb);
    const aspect = entry.thumb.width / entry.thumb.height;
    const width = 1.2 * Math.min(aspect, 1);
    const height = 1.2 * Math.min(1 / aspect, 1);
    const frame = new THREE.Mesh(FRAME_GEO, FRAME_MAT);
    frame.scale.set(width / 1.2, height / 1.2, 1);
    const photo = new THREE.Mesh(
        new THREE.PlaneGeometry(width, height),
        new THREE.MeshBasicMaterial({ map: texture, side: THREE.DoubleSide })
    );
    photo.position.z = 0.04;

    const mesh = new THREE.Group();
    mesh.add(frame, photo);
    mesh.scale.setScalar(0.95);
    mesh.userData.photoEntry = entry;
    mesh.userData.thumbTexture = texture;
    photoMeshGroup.add(mesh);
    const particle = new Particle(mesh, 'PHOTO');
    particleSystem.push(particle);
    mounted.set(entry, particle);
    return particle;
}

export function focusPhotoByMesh(mesh) {
    if (!mesh?.userData.photoEntry) return null;
    STATE.mode = 'FOCUS';
    STATE.focusTarget = mesh;
    return mesh;
}

export function focusPhoto(entry) {
    const index = activePhotos().indexOf(entry);
    if (index < 0) return null;
    if (!mounted.has(entry)) setPhotoPage(Math.floor(index / CONFIG.photos.visibleCount));
    return focusPhotoByMesh(mounted.get(entry)?.mesh);
}

export function focusRandomPhoto() {
    const choices = [...mounted.values()].filter(({ mesh }) => mesh !== STATE.focusTarget);
    const next = choices[Math.floor(Math.random() * choices.length)] || mounted.values().next().value;
    return next ? focusPhotoByMesh(next.mesh) : null;
}

export function focusPhotoByStep(delta = 1) {
    const list = activePhotos();
    if (!list.length) return null;
    const index = list.indexOf(STATE.focusTarget?.userData.photoEntry);
    const start = index >= 0 ? index : page * CONFIG.photos.visibleCount;
    return focusPhoto(list[(start + delta + list.length) % list.length]);
}

export function updatePhotoFocus() {
    const mesh = STATE.mode === 'FOCUS' ? STATE.focusTarget : null;
    if (mesh === detailMesh) return;

    if (detailTexture) {
        detailMesh.children[1].material.map = detailMesh.userData.thumbTexture;
        detailTexture.dispose();
        detailTexture = null;
    }

    detailMesh = mesh;
    const entry = mesh?.userData.photoEntry;
    if (!entry?.source) return;
    loadPhotoCanvas(entry.source, DETAIL_SIZE).then((image) => {
        if (!image || detailMesh !== mesh || STATE.focusTarget !== mesh || STATE.mode !== 'FOCUS') return;
        detailTexture?.dispose();
        detailTexture = makeTexture(image);
        mesh.children[1].material.map = detailTexture;
    });
}

export function removePhoto(entry) {
    const index = entries.indexOf(entry);
    if (index < 0) return;
    entries.splice(index, 1);
    memorialSelection.delete(entry);
    renderPhotoPage();
}

export function movePhoto(entry, offset) {
    const from = entries.indexOf(entry);
    if (from < 0) return;
    const to = THREE.MathUtils.clamp(from + offset, 0, entries.length - 1);
    entries.splice(from, 1);
    entries.splice(to, 0, entry);
    renderPhotoPage();
}

export function isMemorialPhoto(entry) {
    return memorialSelection.has(entry);
}

export function selectMemorialPhoto(entry, selected) {
    if (selected && memorialSelection.size >= CONFIG.photos.posterCount) return false;
    if (selected) memorialSelection.add(entry);
    else memorialSelection.delete(entry);
    return true;
}

function memorialEntries(limit) {
    const list = memorialSelection.size ? entries.filter(isMemorialPhoto) : entries;
    return list.slice(0, limit);
}

export function getMemorialPhotos(limit = CONFIG.photos.posterCount) {
    return memorialEntries(limit).map(({ thumb }) => thumb);
}

export async function loadMemorialPhotos(limit) {
    const images = [];
    for (const entry of memorialEntries(limit)) {
        images.push(await loadPhotoCanvas(entry.source, DETAIL_SIZE) || entry.thumb);
    }
    return images;
}

export async function loadInitialPhotos() {
    const local = await readManifest();
    if (local.length) {
        const { added } = await queueImport(local);
        if (added || entries.length) return;
    }
    if (entries.length) return;

    const images = await Promise.all(CONFIG.preload.fallbackImages.map((url) => loadPhotoCanvas(url, THUMB_SIZE)));
    if (entries.length || !images.some(Boolean) || STATE.mode === 'FOCUS') return;
    samples = images.filter(Boolean).map((thumb) => ({ thumb }));
    renderPhotoPage();
}

async function readManifest() {
    try {
        const response = await fetch(CONFIG.preload.manifest, { cache: 'no-cache' });
        if (!response.ok) return [];
        const list = await response.json();
        return Array.isArray(list)
            ? list.filter((name) => typeof name === 'string' && name).map((name) => `./images/${name}`)
            : [];
    } catch {
        return [];
    }
}

async function loadPhotoCanvas(source, maxSize) {
    const local = source instanceof Blob;
    const url = local ? URL.createObjectURL(source) : source;
    const image = new Image();
    if (!local) image.crossOrigin = 'anonymous';
    image.src = url;
    try {
        await image.decode();
        const scale = Math.min(1, maxSize / Math.max(image.naturalWidth, image.naturalHeight));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(image.naturalWidth * scale));
        canvas.height = Math.max(1, Math.round(image.naturalHeight * scale));
        canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height);
        return canvas;
    } catch {
        return null;
    } finally {
        image.removeAttribute('src');
        if (local) URL.revokeObjectURL(url);
    }
}

function queueImport(sources) {
    async function importPhotos() {
        const pending = [];
        let added = 0;
        let failed = 0;
        for (const source of sources) {
            if (entries.length + added >= CONFIG.photos.maxCount) break;
            const thumb = await loadPhotoCanvas(source, THUMB_SIZE);
            if (!thumb) {
                failed++;
                continue;
            }
            const name = typeof source === 'string' ? source.split('/').at(-1) : source.name;
            pending.push({ source, thumb, name });
            added++;
        }
        if (added) {
            if (!entries.length) page = 0;
            entries.push(...pending);
            renderPhotoPage();
        }
        return { added, failed, skipped: sources.length - added - failed };
    }

    const result = importQueue.then(importPhotos);
    importQueue = result.catch(() => {});
    return result;
}

export function handleImageUpload(event) {
    const files = Array.from(event.target.files || []).filter((file) =>
        file.type.startsWith('image/') || (!file.type && /\.(avif|bmp|gif|heic|heif|ico|jpe?g|png|svg|webp)$/i.test(file.name)));
    event.target.value = '';
    return queueImport(files);
}

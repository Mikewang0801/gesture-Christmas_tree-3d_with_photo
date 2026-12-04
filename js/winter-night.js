import * as THREE from 'three';
import { CONFIG, STATE } from './config.js';
import { mainGroup, scene, setSceneBackdrop } from './scene.js';
import { damp } from './utils.js';

export const giftGroup = new THREE.Group();
const landscape = new THREE.Group();
const lanterns = new THREE.Group();
const boxGeometry = new THREE.BoxGeometry();
const pose = new THREE.Object3D();
const gold = new THREE.Color(0xffdba1);
const warm = new THREE.Color(0xff9e5a);
const bulbPositions = [];
const bulbFlights = [];
let sky;
let lightPath;
let bulbs;
let nightVisible = false;
let skyWidth = 0;
let skyHeight = 0;
let scatterMix = 0;
const bulbCount = () => CONFIG.activeQuality === 'low' ? 70 : 128;

export function initWinterNight() {
    sky = new THREE.CanvasTexture(document.createElement('canvas'));
    sky.colorSpace = THREE.SRGBColorSpace;
    sky.generateMipmaps = false;
    sky.minFilter = THREE.LinearFilter;
    window.addEventListener('resize', () => {
        if (nightVisible) paintSky();
    });

    scene.add(landscape);
    landscape.add(giftGroup);
    mainGroup.add(lanterns);
    createSnowbank();
    createLanterns();

    const ribbons = [
        { x: -4.8, z: 4.4, scale: 1.55, angle: 0.22, enamel: 0x943b55, ribbon: 0xf6c783 },
        { x: 0.8, z: 7.8, scale: 2.0, angle: -0.25, enamel: 0xae694e, ribbon: 0xf1cf9e },
        { x: 4.9, z: 3.9, scale: 1.6, angle: 0.37, enamel: 0x267773, ribbon: 0xf3d494 },
    ];
    ribbons.forEach((options, index) => createGift(options, index));
}

export function applyWinterNight(theme) {
    nightVisible = Boolean(theme.winterNight);
    landscape.visible = nightVisible;
    giftGroup.visible = nightVisible;
    lanterns.visible = nightVisible;
    if (nightVisible) paintSky();
    setSceneBackdrop(nightVisible ? sky : null);
}

function paintSky() {
    const canvas = sky.image;
    const limit = CONFIG.activeQuality === 'low' ? 960 : 1440;
    const scale = Math.min(1, limit / Math.max(window.innerWidth, window.innerHeight));
    const w = Math.max(1, Math.round(window.innerWidth * scale));
    const h = Math.max(1, Math.round(window.innerHeight * scale));
    if (w === skyWidth && h === skyHeight) return;
    skyWidth = canvas.width = w;
    skyHeight = canvas.height = h;
    const ctx = canvas.getContext('2d');
    const unit = Math.min(w, h);
    const twilight = ctx.createLinearGradient(0, 0, 0, h);
    twilight.addColorStop(0, '#040919');
    twilight.addColorStop(0.5, '#0b2038');
    twilight.addColorStop(0.73, '#234154');
    twilight.addColorStop(1, '#07101e');
    ctx.fillStyle = twilight;
    ctx.fillRect(0, 0, w, h);

    let seed = 1739;
    const random = () => {
        seed = (Math.imul(seed, 1664525) + 1013904223) >>> 0;
        return seed / 4294967296;
    };
    const starCount = CONFIG.activeQuality === 'low' ? 92 : 185;
    for (let i = 0; i < starCount; i++) {
        const x = random() * w;
        const y = random() * h * 0.67;
        const size = (0.35 + random() ** 4 * 1.45) * unit / 760;
        ctx.fillStyle = `rgba(213,234,255,${0.22 + random() * 0.65})`;
        ctx.beginPath();
        ctx.arc(x, y, size, 0, Math.PI * 2);
        ctx.fill();
    }

    const curtains = [
        { level: 0.27, phase: 0.1, rgb: '81,244,194', alpha: 0.22 },
        { level: 0.34, phase: 0.62, rgb: '105,168,252', alpha: 0.19 },
    ];
    ctx.globalCompositeOperation = 'screen';
    for (const { level, phase, rgb, alpha } of curtains) {
        const samples = Math.max(150, Math.round(w / 2));
        for (let i = 0; i < samples; i++) {
            const u = i / (samples - 1);
            const y = h * level + unit * (Math.sin(u * 8 + phase) * 0.13 + Math.sin(u * 17 - phase) * 0.035);
            const height = unit * (0.105 + random() * 0.13);
            const strength = alpha * Math.sin(Math.PI * u) ** 0.65 * (0.3 + random() * 0.7);
            const wash = ctx.createLinearGradient(0, y - height, 0, y + height * 0.18);
            wash.addColorStop(0, `rgba(${rgb},0)`);
            wash.addColorStop(0.73, `rgba(${rgb},${strength * 0.35})`);
            wash.addColorStop(0.89, `rgba(${rgb},${strength})`);
            wash.addColorStop(1, `rgba(${rgb},0)`);
            ctx.fillStyle = wash;
            ctx.fillRect(u * w - w / samples, y - height, w / samples * 2, height * 1.18);
        }
    }
    ctx.globalCompositeOperation = 'source-over';

    const ridgeHeight = w / h < 0.8 ? h * 0.84 : h;
    const ridge = (profile, color) => {
        ctx.fillStyle = color;
        ctx.beginPath();
        ctx.moveTo(0, h);
        for (const [x, y] of profile) ctx.lineTo(x * w, y * ridgeHeight);
        ctx.lineTo(w, h);
        ctx.fill();
    };
    ridge([[0, 0.69], [0.10, 0.60], [0.15, 0.58], [0.22, 0.65], [0.28, 0.62],
        [0.34, 0.69], [0.44, 0.63], [0.52, 0.69], [0.64, 0.67], [0.74, 0.56],
        [0.80, 0.61], [0.85, 0.59], [0.92, 0.65], [1, 0.62]], '#203448');
    ctx.fillStyle = 'rgba(148,182,200,0.24)';
    for (const peak of [
        [[0.10, 0.60], [0.15, 0.58], [0.20, 0.63], [0.16, 0.613], [0.14, 0.625], [0.148, 0.595]],
        [[0.689, 0.615], [0.74, 0.56], [0.80, 0.61], [0.765, 0.602], [0.746, 0.616], [0.75, 0.586]],
        [[0.80, 0.61], [0.85, 0.59], [0.887, 0.622], [0.86, 0.613], [0.84, 0.619], [0.847, 0.602]],
    ]) {
        ctx.beginPath();
        peak.forEach(([x, y]) => ctx.lineTo(x * w, y * ridgeHeight));
        ctx.fill();
    }
    ridge([[0, 0.73], [0.09, 0.68], [0.18, 0.72], [0.23, 0.69], [0.30, 0.74],
        [0.41, 0.78], [0.52, 0.74], [0.61, 0.76], [0.70, 0.73], [0.78, 0.67],
        [0.84, 0.72], [0.91, 0.69], [1, 0.75]], '#112538');
    ridge([[0, 0.80], [0.14, 0.77], [0.27, 0.82], [0.43, 0.83], [0.57, 0.81],
        [0.74, 0.82], [0.88, 0.76], [1, 0.78]], '#0a192a');
    sky.needsUpdate = true;
}

function createSnowbank() {
    const canvas = document.createElement('canvas');
    canvas.width = canvas.height = 256;
    const ctx = canvas.getContext('2d');
    const snow = ctx.createRadialGradient(128, 128, 0, 128, 128, 128);
    snow.addColorStop(0, 'rgba(205,192,147,0.78)');
    snow.addColorStop(0.32, 'rgba(150,180,198,0.55)');
    snow.addColorStop(0.72, 'rgba(119,157,184,0.26)');
    snow.addColorStop(1, 'rgba(78,126,166,0)');
    ctx.fillStyle = snow;
    ctx.fillRect(0, 0, 256, 256);
    const map = new THREE.CanvasTexture(canvas);
    map.colorSpace = THREE.SRGBColorSpace;
    const snowbank = new THREE.Mesh(new THREE.PlaneGeometry(43, 36), new THREE.MeshBasicMaterial({
        map, transparent: true, opacity: 0.8, depthWrite: false, fog: false, side: THREE.DoubleSide,
    }));
    snowbank.rotation.x = -Math.PI / 2;
    snowbank.position.set(0, -12.18, 1.0);
    landscape.add(snowbank);

    for (const [radius, opacity] of [[9.5, 0.58], [10.35, 0.28]]) {
        const ring = new THREE.Mesh(new THREE.RingGeometry(radius - 0.035, radius + 0.035, 96),
            new THREE.MeshBasicMaterial({ color: gold, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide }));
        ring.rotation.x = -Math.PI / 2;
        ring.position.set(0, -12.13, 1.0);
        landscape.add(ring);
    }
}

function createLanterns() {
    bulbs = new THREE.InstancedMesh(new THREE.OctahedronGeometry(1), new THREE.MeshBasicMaterial(), bulbCount());
    bulbs.frustumCulled = false;
    for (let i = 0; i < bulbs.count; i++) {
        const t = i / (bulbs.count - 1);
        const angle = t * Math.PI * 2 * 4.6;
        const radius = 7.8 * (1 - t) + 0.5;
        const point = new THREE.Vector3(Math.cos(angle) * radius, -11 + t * 22.8, Math.sin(angle) * radius);
        const flight = new THREE.Vector3(
            point.x * 1.5 + Math.sin(i * 7.3) * 7,
            point.y * 1.1 + Math.cos(i * 1.9) * 3,
            point.z + Math.sin(i * 2.4) * 8
        );
        bulbPositions.push(point);
        bulbFlights.push(flight);
        bulbs.setColorAt(i, i % 5 === 0 ? warm : gold);
    }
    positionBulbs();
    lightPath = new THREE.Line(new THREE.BufferGeometry().setFromPoints(bulbPositions), new THREE.LineBasicMaterial({
        color: 0xf3bf82, transparent: true, opacity: 0.42,
    }));
    lanterns.add(lightPath, bulbs);
}

function positionBulbs() {
    for (let i = 0; i < bulbs.count; i++) {
        pose.position.copy(bulbPositions[i]).lerp(bulbFlights[i], scatterMix);
        pose.scale.setScalar(i % 9 === 0 ? 0.22 : 0.13);
        pose.updateMatrix();
        bulbs.setMatrixAt(i, pose.matrix);
    }
    bulbs.instanceMatrix.needsUpdate = true;
}

function createGift({ x, z, scale, angle, enamel, ribbon }, index) {
    const group = new THREE.Group();
    group.userData.giftIndex = index;
    group.userData.home = new THREE.Vector3(x, -12.1, z);
    group.userData.flight = new THREE.Vector3(x * 1.64, -5.2 + index * 3.4, z + 4 + index);
    group.position.copy(group.userData.home);
    group.scale.setScalar(scale);
    group.rotation.y = angle;
    const wrap = new THREE.MeshStandardMaterial({ color: enamel, emissive: enamel, emissiveIntensity: 0.18, roughness: 0.64 });
    const band = new THREE.MeshStandardMaterial({ color: ribbon, emissive: ribbon, emissiveIntensity: 0.18, metalness: 0.28, roughness: 0.28 });
    const part = (material, w, h, d, y) => {
        const mesh = new THREE.Mesh(boxGeometry, material);
        mesh.scale.set(w, h, d);
        mesh.position.y = y;
        group.add(mesh);
    };
    part(wrap, 1, 0.78, 0.94, 0.39);
    part(wrap, 1.08, 0.19, 1.02, 0.79);
    part(band, 0.15, 0.78, 0.956, 0.395);
    part(band, 1.017, 0.78, 0.15, 0.395);
    part(band, 0.16, 0.2, 1.027, 0.795);
    part(band, 1.087, 0.2, 0.16, 0.795);
    const bowGeometry = new THREE.TorusGeometry(0.17, 0.045, 6, 14);
    for (const side of [-1, 1]) {
        const bow = new THREE.Mesh(bowGeometry, band);
        bow.position.set(side * 0.16, 0.96, 0);
        bow.rotation.set(0.24, 0.15, side * 0.34);
        bow.scale.set(1.2, 0.62, 1);
        group.add(bow);
    }
    giftGroup.add(group);
}

export function updateWinterNight(dt, elapsed) {
    if (!nightVisible) return;
    const scattered = STATE.mode === 'SCATTER' || STATE.mode === 'FOCUS' || STATE.mode === 'HEART';
    const blend = damp(3, dt);
    const targetMix = scattered ? 1 : 0;
    if (scatterMix !== targetMix) {
        scatterMix = Math.abs(scatterMix - targetMix) < 0.006
            ? targetMix : THREE.MathUtils.lerp(scatterMix, targetMix, blend);
        positionBulbs();
    }
    for (const gift of giftGroup.children) {
        const { home, flight, giftIndex } = gift.userData;
        gift.position.lerp(scattered ? flight : home, blend);
        gift.rotation.z = THREE.MathUtils.lerp(gift.rotation.z, scattered ? Math.sin(elapsed + giftIndex) * 0.23 : 0, blend);
    }
    const glow = 0.86 + Math.sin(elapsed * 1.4) * 0.14;
    lightPath.material.opacity = THREE.MathUtils.lerp(lightPath.material.opacity, scattered ? 0.06 : 0.4, blend);
    bulbs.material.color.setScalar(glow);
}

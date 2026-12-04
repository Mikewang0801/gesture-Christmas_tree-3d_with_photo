/**
 * Three.js 场景搭建：渲染器、相机、灯光、环境贴图、Bloom 后期、鼠标轨道控制，
 * 以及多风格背景/雾效/灯光/Bloom 的实时切换与平滑过渡。
 */
import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';

import { CONFIG, STATE } from './config.js';
import { damp } from './utils.js';

export let scene;
export let camera;
export let renderer;
export let composer;
export let controls;
/** 整棵树（装饰物 + 星尘 + 照片 + 顶饰）都挂在这个 group 上。 */
export let mainGroup;

export const clock = new THREE.Clock();

let bloomPass = null;
let ambientLight = null;
let innerLight = null;
let spotGold = null;
let spotBlue = null;
let fillLight = null;

const _targetBg = new THREE.Color(CONFIG.colors.bg);
const _targetFog = new THREE.Color(CONFIG.colors.fog);
const backgroundColor = new THREE.Color(CONFIG.colors.bg);
let backdropActive = false;
const titlePanel = document.querySelector('.title-wrap');
const controlsPanel = document.querySelector('.controls-wrapper');
let _targetFogDensity = 0.012;

export function initScene() {
    const container = document.getElementById('canvas-container');

    scene = new THREE.Scene();
    scene.background = backgroundColor;
    scene.fog = new THREE.FogExp2(CONFIG.colors.fog, 0.012);

    camera = new THREE.PerspectiveCamera(42, window.innerWidth / window.innerHeight, 0.1, 1000);
    camera.position.set(0, 2, CONFIG.camera.z);

    renderer = new THREE.WebGLRenderer({ antialias: true, alpha: true, powerPreference: 'high-performance' });
    renderer.setSize(window.innerWidth, window.innerHeight);
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, CONFIG.render.pixelRatio));
    renderer.toneMapping = THREE.ReinhardToneMapping;
    renderer.toneMappingExposure = 2.1;
    container.appendChild(renderer.domElement);

    mainGroup = new THREE.Group();
    scene.add(mainGroup);

    setupEnvironment();
    setupLights();
    setupControls();
    setupPostProcessing();

    const layoutObserver = new ResizeObserver(updateFraming);
    layoutObserver.observe(titlePanel);
    layoutObserver.observe(controlsPanel);
    window.addEventListener('resize', onResize);
}

function setupEnvironment() {
    const pmrem = new THREE.PMREMGenerator(renderer);
    scene.environment = pmrem.fromScene(new RoomEnvironment(), 0.04).texture;
    pmrem.dispose();
}

function setupLights() {
    ambientLight = new THREE.AmbientLight(0xffffff, 0.6);
    scene.add(ambientLight);

    innerLight = new THREE.PointLight(0xffaa00, 2, 24);
    innerLight.position.set(0, 5, 0);
    mainGroup.add(innerLight);

    spotGold = new THREE.SpotLight(0xffcc66, 1200);
    spotGold.position.set(30, 40, 40);
    spotGold.angle = 0.5;
    spotGold.penumbra = 0.5;
    scene.add(spotGold);

    spotBlue = new THREE.SpotLight(0x6688ff, 800);
    spotBlue.position.set(-30, 20, -30);
    scene.add(spotBlue);

    fillLight = new THREE.DirectionalLight(0xffeebb, 0.8);
    fillLight.position.set(0, 0, 50);
    scene.add(fillLight);
}

function setupControls() {
    controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.dampingFactor = 0.06;
    controls.enablePan = false;
    controls.minDistance = CONFIG.camera.minDistance;
    controls.maxDistance = CONFIG.camera.maxDistance;
    controls.target.set(0, 2, 0);

    controls.addEventListener('start', () => { STATE.userControllingCamera = true; });
    controls.addEventListener('end', () => { STATE.userControllingCamera = false; });

    controls.update();
}

function setupPostProcessing() {
    bloomPass = new UnrealBloomPass(
        new THREE.Vector2(window.innerWidth, window.innerHeight),
        1.5, 0.4, 0.85
    );
    bloomPass.threshold = 0.58;
    bloomPass.strength = 0.52;
    bloomPass.radius = 0.45;

    composer = new EffectComposer(renderer);
    composer.addPass(new RenderPass(scene, camera));
    composer.addPass(bloomPass);
}

/** 立即或平滑将当前风格应用到场景背景、灯光、Bloom 与 CSS 主题变量。 */
export function applySceneTheme(theme, immediate = false) {
    _targetBg.setHex(theme.bg);
    _targetFog.setHex(theme.fog);
    _targetFogDensity = theme.fogDensity;

    if (immediate && scene) {
        backgroundColor.copy(_targetBg);
        scene.fog.color.copy(_targetFog);
        scene.fog.density = _targetFogDensity;
    }

    if (bloomPass && theme.bloom) {
        bloomPass.threshold = theme.bloom.threshold;
        bloomPass.strength = theme.bloom.strength;
        bloomPass.radius = theme.bloom.radius;
    }

    if (theme.lights) {
        if (ambientLight) ambientLight.color.setHex(theme.lights.ambient);
        if (innerLight) innerLight.color.setHex(theme.lights.inner);
        if (spotGold) spotGold.color.setHex(theme.lights.spotA);
        if (spotBlue) spotBlue.color.setHex(theme.lights.spotB);
        if (fillLight) fillLight.color.setHex(theme.lights.fill);
    }

    const rootStyle = document.documentElement.style;
    rootStyle.setProperty('--theme-accent', theme.cssAccent);
    rootStyle.setProperty('--theme-glow', theme.cssGlow);
    rootStyle.setProperty('--theme-title-top', theme.cssTitleTop);
    rootStyle.setProperty('--theme-title-bottom', theme.cssTitleBottom);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
        metaTheme.setAttribute('content', '#' + _targetBg.getHexString());
    }
}

export function setSceneBackdrop(texture) {
    scene.background = texture || backgroundColor;
    backdropActive = Boolean(texture);
    updateFraming();
}

/** 在主渲染循环中平滑过渡夜空背景、雾色与派对灯光脉冲。 */
export function updateSceneThemeLerp(dt, audioEnergy = 0) {
    if (!scene) return;
    const k = damp(3.5, dt);
    backgroundColor.lerp(_targetBg, k);
    scene.fog.color.lerp(_targetFog, k);
    scene.fog.density = THREE.MathUtils.lerp(scene.fog.density, _targetFogDensity, k);

    if (innerLight) {
        const boost = STATE.partyMode ? (1.8 + audioEnergy * 2.2) : (1.5 + audioEnergy * 1.1);
        innerLight.intensity = THREE.MathUtils.lerp(innerLight.intensity, boost, damp(8, dt));
    }
}

function updateFraming() {
    const width = window.innerWidth;
    const height = window.innerHeight;
    camera.aspect = width / height;
    if (!backdropActive || camera.aspect >= 0.8) {
        camera.zoom = 1;
        camera.clearViewOffset();
        return;
    }

    // 将默认取景中的树顶和礼盒留在标题与操作栏之间。
    const defaultOffset = height * 0.187;
    const defaultCenter = height / 2 - defaultOffset;
    const frameTop = height * 0.065;
    const frameBottom = height * 0.66;
    const contentTop = Math.max(frameTop, titlePanel.getBoundingClientRect().bottom + 8);
    const contentBottom = Math.min(frameBottom, controlsPanel.getBoundingClientRect().top - 14);
    const scale = THREE.MathUtils.clamp((contentBottom - contentTop) / (frameBottom - frameTop), 0.1, 1);
    const projectedTop = defaultCenter + (frameTop - defaultCenter) * scale;
    camera.zoom = 0.72 * scale;
    camera.setViewOffset(width, height, 0, defaultOffset + projectedTop - contentTop, width, height);
}

function onResize() {
    updateFraming();
    renderer.setSize(window.innerWidth, window.innerHeight);
    composer.setSize(window.innerWidth, window.innerHeight);
}

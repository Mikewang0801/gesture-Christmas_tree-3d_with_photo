/**
 * 单个粒子的行为：在「树形」「散开」「聚焦」「3D爱心」四种目标位置之间丝滑插值。
 */
import * as THREE from 'three';
import { CONFIG } from './config.js';
import { camera, mainGroup, clock } from './scene.js';
import { damp, sampleHeartPoint } from './utils.js';

const _tmpScale = new THREE.Vector3();
const _tmpTarget = new THREE.Vector3();
const _invMatrix = new THREE.Matrix4();

export const particleSystem = [];
export const instancedMeshes = [];

export function registerInstancedMesh(mesh) {
    instancedMeshes.push(mesh);
    return mesh;
}

export class Particle {
    /**
     * @param {THREE.Object3D} mesh
     * @param {string} type
     * @param {boolean} isDust
     * @param {{mesh: THREE.InstancedMesh, index: number} | null} instanced
     */
    constructor(mesh, type, isDust = false, instanced = null) {
        this.mesh = mesh;
        this.type = type;
        this.isDust = isDust;
        this.instanced = instanced;

        this.posTree = new THREE.Vector3();
        this.posScatter = new THREE.Vector3();
        this.posHeart = new THREE.Vector3();
        this.baseScale = mesh.scale.x;

        const speedMult = type === 'PHOTO' ? 0.3 : 2.0;
        this.spinSpeed = new THREE.Vector3(
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult,
            (Math.random() - 0.5) * speedMult
        );

        this.calculatePositions();
    }

    calculatePositions() {
        this.randomizeScatterPosition(this.isDust ? 12 : 8, this.isDust ? 20 : 12);
        sampleHeartPoint(Math.random(), Math.random(), Math.random(), this.posHeart);

        if (this.type === 'PHOTO') {
            // 照片挂在 3D 爱心外缘，避免被粒子埋住
            this.posHeart.multiplyScalar(1.12);
            this.posHeart.z += this.posHeart.z >= 0 ? 1.4 : -1.4;
            this.posTree.set(0, 0, 0);
            return;
        }

        const h = CONFIG.particles.treeHeight;
        const t = Math.pow(Math.random(), 0.8);
        const y = t * h - h / 2;

        const rMax = Math.max(CONFIG.particles.treeRadius * (1.0 - t), 0.5);
        const angle = t * 50 * Math.PI + Math.random() * Math.PI;
        const r = rMax * (0.8 + Math.random() * 0.4);

        this.posTree.set(Math.cos(angle) * r, y, Math.sin(angle) * r);
    }

    /** 在一个球壳里均匀取点，作为散开时的位置。 */
    randomizeScatterPosition(minR, spread) {
        const r = minR + Math.random() * spread;
        const theta = Math.random() * Math.PI * 2;
        const phi = Math.acos(2 * Math.random() - 1);
        this.posScatter.set(
            r * Math.sin(phi) * Math.cos(theta),
            r * Math.sin(phi) * Math.sin(theta),
            r * Math.cos(phi)
        );
    }

    update(dt, mode, focusTargetMesh, ornamentVisibility = 1, audioEnergy = 0) {
        const isFocused = mode === 'FOCUS' && this.mesh === focusTargetMesh;

        let target;
        if (isFocused) {
            _invMatrix.copy(mainGroup.matrixWorld).invert();
            const distance = Math.max(15, 10 / camera.aspect);
            target = _tmpTarget.set(0, 0, -distance).applyMatrix4(camera.matrixWorld).applyMatrix4(_invMatrix);
        } else if (mode === 'HEART') {
            target = this.posHeart;
        } else if (mode === 'SCATTER' || mode === 'FOCUS') {
            target = this.posScatter;
        } else {
            target = this.posTree;
        }

        this.mesh.position.lerp(target, damp(isFocused ? 5.0 : 2.3, dt));

        if (mode === 'SCATTER') {
            this.mesh.rotation.x += this.spinSpeed.x * dt;
            this.mesh.rotation.y += this.spinSpeed.y * dt;
            this.mesh.rotation.z += this.spinSpeed.z * dt;
        } else if (mode === 'TREE' || mode === 'HEART') {
            if (this.type === 'PHOTO') {
                this.mesh.lookAt(0, this.mesh.position.y, 0);
                this.mesh.rotateY(Math.PI);
            } else {
                const k = damp(1.2, dt);
                this.mesh.rotation.x = THREE.MathUtils.lerp(this.mesh.rotation.x, 0, k);
                this.mesh.rotation.z = THREE.MathUtils.lerp(this.mesh.rotation.z, 0, k);
                this.mesh.rotation.y += 0.5 * dt;
            }
        }

        if (isFocused) this.mesh.lookAt(camera.position);

        const goalScale = this.targetScale(mode, isFocused, ornamentVisibility, audioEnergy);
        this.mesh.scale.lerp(_tmpScale.setScalar(goalScale), damp(4.5, dt));

        if (this.instanced) {
            this.mesh.updateMatrix();
            this.instanced.mesh.setMatrixAt(this.instanced.index, this.mesh.matrix);
        }
    }

    targetScale(mode, isFocused, ornamentVisibility, audioEnergy) {
        if (this.isDust) {
            if (mode === 'TREE') return 0;
            return this.baseScale * (0.8 + 0.4 * Math.sin(clock.elapsedTime * 4 + this.mesh.id)) * (1 + audioEnergy * 0.35);
        }
        if (this.type === 'PHOTO') {
            if (mode === 'FOCUS') {
                if (isFocused) {
                    const groupScale = Math.max(0.55, mainGroup.scale.x);
                    return 4.5 / groupScale;
                }
                return this.baseScale * 0.78;
            }
            if (mode === 'SCATTER') return this.baseScale * 2.5;
            if (mode === 'HEART') return this.baseScale * 1.15;
            return this.baseScale;
        }
        // 纯星尘风格将实体装饰方块平滑缩至 0
        if (ornamentVisibility <= 0.001) return 0;
        const beat = 1 + audioEnergy * 0.18;
        if (mode === 'FOCUS') return this.baseScale * ornamentVisibility * 0.75 * beat;
        return this.baseScale * ornamentVisibility * beat;
    }
}

/** 每帧更新全部粒子，最后统一提交实例矩阵。 */
export function updateParticles(dt, mode, focusTarget, ornamentVisibility = 1, audioEnergy = 0) {
    for (const p of particleSystem) {
        p.update(dt, mode, focusTarget, ornamentVisibility, audioEnergy);
    }
    for (const m of instancedMeshes) {
        m.instanceMatrix.needsUpdate = true;
    }
}

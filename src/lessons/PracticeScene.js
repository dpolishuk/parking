import * as THREE from 'three';
import { World, FIXED_DT } from '../physics/World.js';
import { Vehicle } from '../physics/Vehicle.js';
import { CarMesh } from '../scene/CarMesh.js';
import { Scene } from '../scene/Scene.js';
import { KeyboardInput } from '../input/KeyboardInput.js';
import { CameraPresets } from './CameraPresets.js';
import { LESSONS } from './lessonData.js';
import { TireTrailManager } from './TireTrailManager.js';

const MAX_ACCUMULATED_TIME = 0.25;

/**
 * Interactive 3D practice scene for the lessons page.
 *
 * PracticeScene owns a Three.js renderer, a Cannon-es physics world, and a
 * raycast vehicle. Its dispose() method tears down all of these resources so
 * that the scene can be recreated without leaking memory or event listeners.
 */
export class PracticeScene {
    /**
     * @param {string} [containerId='practice-container']
     * @param {string} [initialMode='parallel']
     */
    constructor(containerId = 'practice-container', initialMode = 'parallel') {
        this.mode = null;
        this.cameraName = 'topDown';
        this.startPose = { x: 0, y: 1.0, z: 0, yaw: 0 };

        this.clock = new THREE.Clock();
        this.accumulator = 0;
        this.isDisposed = false;
        this.animationFrameId = null;

        this.input = new KeyboardInput();
        this.world = new World();
        this.scene = new Scene(containerId);
        this.scene.getDomElement().dataset.testid = 'practice-canvas';

        this.carMesh = new CarMesh();
        this.scene.add(this.carMesh.getMesh());

        this.trailManager = new TireTrailManager(this.scene);

        this.vehicle = null;

        this._onResize = this.handleResize.bind(this);
        this.setupResize();
        this.setMode(initialMode);
        this.loop();
    }

    /** Attach the window resize listener. */
    setupResize() {
        window.addEventListener('resize', this._onResize);
    }

    /** Resize the renderer when the window or container changes size. */
    handleResize() {
        this.scene?.resizeToContainer();
    }

    /**
     * Derive the starting pose for a lesson from its first phase.
     * @param {string} mode
     * @returns {{ x: number, y: number, z: number, yaw: number }}
     */
    getStartPose(mode) {
        const lesson = LESSONS[mode];
        const pose = lesson?.phases?.[0]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        return {
            x: pose.x ?? 0,
            y: 1.0,
            z: pose.z ?? 0,
            yaw: pose.yaw ?? 0,
        };
    }

    /**
     * Switch the practice scene to a different lesson mode.
     * @param {string} mode
     */
    setMode(mode) {
        if (!LESSONS[mode]) {
            console.warn('Unknown practice mode:', mode);
            return;
        }

        this.trailManager?.clear();

        this.mode = mode;
        this.startPose = this.getStartPose(mode);

        if (this.vehicle) {
            this.vehicle.setStartPose(this.startPose);
            this.vehicle.reset();
        } else {
            this.vehicle = new Vehicle(this.world, {
                x: this.startPose.x,
                y: this.startPose.y,
                z: this.startPose.z,
            });
            this.vehicle.setStartPose(this.startPose);
            this.vehicle.reset();
        }

        this.applyCameraPreset(this.cameraName);
    }

    /** Reset the vehicle to the current lesson start pose. */
    reset() {
        this.input?.clear();
        this.trailManager?.clear();
        this.vehicle?.reset();
        this.applyCameraPreset(this.cameraName);
    }

    /**
     * Change the active camera preset.
     * @param {string} name
     */
    setCamera(name) {
        if (!CameraPresets[name]) {
            console.warn('Unknown camera preset:', name);
            return;
        }
        this.cameraName = name;
        this.applyCameraPreset(name);
    }

    /**
     * Apply a named camera preset relative to the vehicle.
     * @param {string} name
     */
    applyCameraPreset(name) {
        if (!this.vehicle) return;

        const chassisBody = this.vehicle.getChassisBody();
        const position = new THREE.Vector3(
            chassisBody.position.x,
            chassisBody.position.y,
            chassisBody.position.z
        );
        const quaternion = new THREE.Quaternion(
            chassisBody.quaternion.x,
            chassisBody.quaternion.y,
            chassisBody.quaternion.z,
            chassisBody.quaternion.w
        );

        CameraPresets[name].apply(this.scene.camera, position, quaternion);
    }

    /** Main simulation loop. */
    loop() {
        if (this.isDisposed) return;
        this.animationFrameId = requestAnimationFrame(() => this.loop());

        const dt = Math.min(this.clock.getDelta(), MAX_ACCUMULATED_TIME);
        this.accumulator += dt;

        while (this.accumulator >= FIXED_DT) {
            this.updatePhysics(FIXED_DT);
            this.accumulator -= FIXED_DT;
        }

        this.updateVisuals();
        this.scene.render();
    }

    /**
     * Step physics and vehicle input.
     * @param {number} dt
     */
    updatePhysics(dt) {
        const input = this.input.getInput();

        if (input.reset) {
            this.reset();
        }

        const throttle = input.throttle - input.brake;
        this.vehicle.setThrottle(throttle);
        this.vehicle.setBrake(input.brake);
        this.vehicle.setSteering(input.steer);
        this.vehicle.update(dt);

        this.world.step(dt);
    }

    /** Sync the visual mesh and camera to the physics state. */
    updateVisuals() {
        const chassisBody = this.vehicle.getChassisBody();
        const vehicle = this.vehicle.getVehicle();

        this.carMesh.update(chassisBody, vehicle);

        this.trailManager.sample({
            fl: vehicle.wheelInfos[0].worldTransform.position,
            fr: vehicle.wheelInfos[1].worldTransform.position,
            rl: vehicle.wheelInfos[2].worldTransform.position,
            rr: vehicle.wheelInfos[3].worldTransform.position,
        });
        this.trailManager.updateGeometry();

        this.applyCameraPreset(this.cameraName);
    }

    /**
     * Dispose of all owned resources: cancel the animation loop, remove event
     * listeners, remove the canvas, dispose the renderer, and tear down the
     * physics world.
     */
    dispose() {
        this.isDisposed = true;

        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.input?.destroy();
        window.removeEventListener('resize', this._onResize);

        this.trailManager?.dispose();

        if (this.vehicle) {
            const vehicle = this.vehicle.getVehicle();
            const world = this.world?.getWorld();
            if (vehicle && world && typeof vehicle.removeFromWorld === 'function') {
                try {
                    vehicle.removeFromWorld(world);
                } catch (error) {
                    console.warn('Failed to remove vehicle from physics world:', error);
                }
            }
            this.vehicle = null;
        }

        this.scene?.dispose();
        this.world?.clear();

        this.input = null;
        this.scene = null;
        this.world = null;
        this.carMesh = null;
    }
}

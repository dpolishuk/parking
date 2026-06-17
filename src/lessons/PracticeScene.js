import * as THREE from 'three';
import { World, FIXED_DT } from '../physics/World.js';
import { Vehicle } from '../physics/Vehicle.js';
import { CarMesh } from '../scene/CarMesh.js';
import { Scene } from '../scene/Scene.js';
import { KeyboardInput } from '../input/KeyboardInput.js';
import { CameraPresets } from './CameraPresets.js';
import { LESSONS } from './lessonData.js';

const MAX_ACCUMULATED_TIME = 0.25;

export class PracticeScene {
    constructor(containerId = 'practice-container', initialMode = 'parallel') {
        this.mode = null;
        this.cameraName = 'topDown';
        this.startPose = { x: 0, y: 1.0, z: 0, yaw: 0 };

        this.clock = new THREE.Clock();
        this.accumulator = 0;
        this.isDisposed = false;

        this.input = new KeyboardInput();
        this.world = new World();
        this.scene = new Scene(containerId);
        this.scene.getDomElement().dataset.testid = 'practice-canvas';

        this.carMesh = new CarMesh();
        this.scene.add(this.carMesh.getMesh());

        this.vehicle = null;

        this.setupResize();
        this.setMode(initialMode);
        this.loop();
    }

    setupResize() {
        window.addEventListener('resize', () => {
            this.scene.resizeToContainer();
        });
    }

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

    setMode(mode) {
        if (!LESSONS[mode]) {
            console.warn('Unknown practice mode:', mode);
            return;
        }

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

    reset() {
        this.vehicle?.reset();
        this.applyCameraPreset(this.cameraName);
    }

    setCamera(name) {
        if (!CameraPresets[name]) {
            console.warn('Unknown camera preset:', name);
            return;
        }
        this.cameraName = name;
        this.applyCameraPreset(name);
    }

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

    loop() {
        if (this.isDisposed) return;
        requestAnimationFrame(() => this.loop());

        const dt = Math.min(this.clock.getDelta(), MAX_ACCUMULATED_TIME);
        this.accumulator += dt;

        while (this.accumulator >= FIXED_DT) {
            this.updatePhysics(FIXED_DT);
            this.accumulator -= FIXED_DT;
        }

        this.updateVisuals();
        this.scene.render();
    }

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

    updateVisuals() {
        const chassisBody = this.vehicle.getChassisBody();
        const vehicle = this.vehicle.getVehicle();

        this.carMesh.update(chassisBody, vehicle);
        this.applyCameraPreset(this.cameraName);
    }

    dispose() {
        this.isDisposed = true;
        this.input?.destroy();
    }
}

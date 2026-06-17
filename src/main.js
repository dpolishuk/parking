import * as THREE from 'three';
import { World, FIXED_DT } from './physics/World.js';
import { Vehicle } from './physics/Vehicle.js';
import { KeyboardInput } from './input/KeyboardInput.js';
import { CarMesh } from './scene/CarMesh.js';
import { Scene } from './scene/Scene.js';

// Constants
const MAX_ACCUMULATED_TIME = 0.25;

class App {
    constructor() {
        this.clock = new THREE.Clock();
        this.accumulator = 0;

        this.input = new KeyboardInput();
        this.world = new World();
        this.scene = new Scene();
        this.vehicle = new Vehicle(this.world, { x: 0, y: 1.0, z: 0 });
        this.carMesh = new CarMesh();

        this.scene.add(this.carMesh.getMesh());

        this.speedDisplay = document.getElementById('speed-display');

        this.setupResize();
        this.loop();
    }

    setupResize() {
        window.addEventListener('resize', () => {
            this.scene.resize(window.innerWidth, window.innerHeight);
        });
    }

    loop() {
        requestAnimationFrame(() => this.loop());

        const dt = Math.min(this.clock.getDelta(), MAX_ACCUMULATED_TIME);
        this.accumulator += dt;

        // Fixed timestep physics
        while (this.accumulator >= FIXED_DT) {
            this.updatePhysics(FIXED_DT);
            this.accumulator -= FIXED_DT;
        }

        // Render
        this.updateVisuals();
        this.scene.render();
    }

    updatePhysics(dt) {
        const input = this.input.getInput();

        if (input.reset) {
            this.vehicle.reset();
        }

        // S: brake and reverse; W: throttle forward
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
        this.scene.setCameraTarget(position, quaternion);

        // Update HUD
        if (this.speedDisplay) {
            this.speedDisplay.textContent = Math.round(this.vehicle.getCurrentSpeedKmh());
        }
    }
}

// Bootstrap when DOM is ready. The full App object is not exposed on window;
// a narrow test API is installed for use by the smoke tests.
document.addEventListener('DOMContentLoaded', () => {
    const app = new App();
    window.__appTestApi = {
        isReady: () => true,
        getChassisY: () => app.vehicle.getChassisBody().position.y,
        getChassisPosition: () => ({
            x: app.vehicle.getChassisBody().position.x,
            z: app.vehicle.getChassisBody().position.z,
        }),
        getChassisSpeedKmh: () => app.vehicle.getCurrentSpeedKmh(),
    };
});

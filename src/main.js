import * as THREE from 'three';
import { World, FIXED_DT } from './physics/World.js';
import { Vehicle } from './physics/Vehicle.js';
import { KeyboardInput } from './input/KeyboardInput.js';
import { CarModel } from './scene/CarModel.js';
import { Scene } from './scene/Scene.js';
import { ParkingScene } from './scene/ParkingScene.js';
import { ParkingJudge } from './game/ParkingJudge.js';
import { GameState } from './game/GameState.js';
import { HUD } from './ui/HUD.js';

// Constants
const MAX_ACCUMULATED_TIME = 0.25;

class App {
    constructor() {
        this.clock = new THREE.Clock();
        this.accumulator = 0;

        this.input = new KeyboardInput();
        this.world = new World();
        this.scene = new Scene();
        this.vehicle = new Vehicle(this.world, { x: 0, y: 1.0, z: 6 });
        this.carModel = new CarModel();
        this.parkingScene = new ParkingScene(this.scene.getScene(), this.world);
        this.parkingJudge = new ParkingJudge(this.parkingScene, this.vehicle, this.world);
        this.hud = new HUD(this.vehicle);
        this.gameState = new GameState(this.hud);
        this.wasParked = false;

        this.setupResize();
        this.setupModeSwitch();

        // Load the car model before starting the simulation loop.
        this.init();
    }

    async init() {
        this.scene.logModelLoading();
        await this.carModel.load();
        this.scene.add(this.carModel.getMesh());

        // Default mode
        this.parkingScene.build('parallel');
        this.vehicle.setMode('parallel');
        this.vehicle.reset();

        this.parkingJudge.refreshTargetZone();
        this.gameState.startAttempt('parallel');

        this.loop();
    }

    setupResize() {
        window.addEventListener('resize', () => {
            this.scene.resize(window.innerWidth, window.innerHeight);
        });
    }

    setupModeSwitch() {
        window.setMode = (mode) => {
            if (mode !== 'parallel' && mode !== 'perpendicular') return;

            this.parkingScene.build(mode);
            this.vehicle.setMode(mode);
            this.vehicle.reset();

            // Update judge target zone reference
            this.parkingJudge.refreshTargetZone();
            this.gameState.startAttempt(mode);
            this.wasParked = false;

            // Toggle button active classes
            const btnParallel = document.getElementById('btn-parallel');
            const btnPerpendicular = document.getElementById('btn-perpendicular');
            const activeClass = 'bg-blue-600 hover:bg-blue-500';
            const inactiveClass = 'bg-gray-700 hover:bg-gray-600';

            if (btnParallel && btnPerpendicular) {
                if (mode === 'parallel') {
                    btnParallel.classList.remove(...inactiveClass.split(' '));
                    btnParallel.classList.add(...activeClass.split(' '));
                    btnPerpendicular.classList.remove(...activeClass.split(' '));
                    btnPerpendicular.classList.add(...inactiveClass.split(' '));
                } else {
                    btnPerpendicular.classList.remove(...inactiveClass.split(' '));
                    btnPerpendicular.classList.add(...activeClass.split(' '));
                    btnParallel.classList.remove(...activeClass.split(' '));
                    btnParallel.classList.add(...inactiveClass.split(' '));
                }
            }
        };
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

        // Update game state and UI in the render/UI layer
        this.parkingJudge.update(dt);
        const input = this.input.getInput();
        this.gameState.update(this.parkingJudge, input, dt);
        this.hud.update(this.parkingJudge);

        const parked = this.parkingJudge.isParked();
        if (parked && !this.wasParked) {
            this.gameState.finishAttempt(this.parkingJudge);
        }
        this.wasParked = parked;

        // Render
        this.updateVisuals();
        this.scene.render();
    }

    updatePhysics(dt) {
        const input = this.input.getInput();

        if (input.reset) {
            this.vehicle.reset();
            this.parkingJudge.clearCollisions();
            this.gameState.startAttempt(this.gameState.mode);
            this.wasParked = false;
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

        this.carModel.update(chassisBody, vehicle);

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
    }
}

// Bootstrap when DOM is ready
document.addEventListener('DOMContentLoaded', () => {
    window.app = new App();
});

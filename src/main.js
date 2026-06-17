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
import { ReplayRecorder } from './game/ReplayRecorder.js';
import { ReplayPlayer } from './game/ReplayPlayer.js';
import { Effects } from './scene/Effects.js';
import { CoachingOverlays } from './scene/CoachingOverlays.js';

// Expose THREE for Playwright tests.
window.THREE = THREE;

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
        this.ghostCarModel = new CarModel();
        this.parkingScene = new ParkingScene(this.scene.getScene(), this.world);
        this.parkingJudge = new ParkingJudge(this.parkingScene, this.vehicle, this.world);
        this.hud = new HUD(this.vehicle);
        this.gameState = new GameState(this.hud);
        this.replayRecorder = new ReplayRecorder();
        this.replayPlayer = new ReplayPlayer(this.scene, this.ghostCarModel);
        this.effects = new Effects(this.scene.getScene());
        this.coachingOverlays = new CoachingOverlays(this.scene.getScene());
        this.wasParked = false;
        this.replayHudDirty = false;

        this.setupResize();
        this.setupModeSwitch();
        this.setupReplayToggle();

        // Load the car model before starting the simulation loop.
        this.init().catch((err) => {
            console.error('App initialization failed:', err);
        });
    }

    async init() {
        console.log('Loading car model...');
        await Promise.all([this.carModel.load(), this.ghostCarModel.load()]);
        this.scene.add(this.carModel.getMesh());

        this.ghostCarModel.makeGhostly();
        this.ghostCarModel.setVisible(false);
        this.scene.add(this.ghostCarModel.getMesh());

        // Default mode
        this.parkingScene.build('parallel');
        this.vehicle.setMode('parallel');
        this.vehicle.reset();
        this.syncCoachingOverlays();

        this.parkingJudge.refreshTargetZone();
        this.gameState.startAttempt('parallel');
        this.replayRecorder.start();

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

            this.stopReplay();
            this.parkingScene.build(mode);
            this.vehicle.setMode(mode);
            this.vehicle.reset();
            this.effects.clear();

            // Update judge target zone reference
            this.parkingJudge.refreshTargetZone();
            this.syncCoachingOverlays();
            this.gameState.startAttempt(mode);
            this.replayRecorder.clear();
            this.replayRecorder.start();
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

    setupReplayToggle() {
        window.toggleReplay = () => {
            if (this.replayPlayer.isPlaying()) {
                this.stopReplay();
            } else {
                const recording = this.replayRecorder.getRecording();
                if (recording.length > 0) {
                    this.startReplay(recording);
                }
            }
        };
    }

    syncCoachingOverlays() {
        this.coachingOverlays.setTargetZone(this.parkingScene.targetZone);
        this.coachingOverlays.setObstacles(this.parkingScene.getObstacleMeshes());
    }

    startReplay(recording) {
        this.replayPlayer.play(recording);
        this.carModel.setVisible(false);
        this.ghostCarModel.setVisible(true);
        this.coachingOverlays.setVisible(false);
        this.hud.setReplayActive(true);
    }

    // Physics/visual-only stop. Must NOT touch the DOM — UI sync belongs in
    // the render layer to avoid DOM manipulation inside the fixed-timestep loop.
    stopReplayCore() {
        if (!this.replayPlayer.isPlaying()) return false;
        this.replayPlayer.stop();

        // Snap the live vehicle to the final replay pose so it does not stay
        // at the start position while the ghost was replaying.
        const recording = this.replayRecorder.getRecording();
        if (recording.length > 0) {
            const snapshot = recording[recording.length - 1];
            const body = this.vehicle.getChassisBody();
            body.position.set(snapshot.position.x, snapshot.position.y, snapshot.position.z);
            body.quaternion.set(
                snapshot.quaternion.x,
                snapshot.quaternion.y,
                snapshot.quaternion.z,
                snapshot.quaternion.w
            );
            body.velocity.set(0, 0, 0);
            body.angularVelocity.set(0, 0, 0);
            body.wakeUp();
        }

        this.carModel.setVisible(true);
        this.ghostCarModel.setVisible(false);
        return true;
    }

    stopReplay() {
        this.stopReplayCore();
        this.coachingOverlays.setVisible(true);
        this.hud.setReplayActive(false);
    }

    loop() {
        requestAnimationFrame(() => this.loop());

        const dt = Math.min(this.clock.getDelta(), MAX_ACCUMULATED_TIME);
        this.accumulator += dt;

        // Fixed timestep physics (only when not in replay)
        if (!this.replayPlayer.isPlaying()) {
            while (this.accumulator >= FIXED_DT) {
                this.updatePhysics(FIXED_DT);
                this.accumulator -= FIXED_DT;
            }
        } else {
            // During replay, consume accumulated time without stepping physics.
            this.accumulator = 0;
        }

        // Update replay playback in the render layer (visual-only, no physics).
        this.replayPlayer.update(dt);

        // Sync replay HUD state in the render/UI layer, not inside the physics step.
        if (this.replayHudDirty) {
            this.hud.setReplayActive(this.replayPlayer.isPlaying());
            this.replayHudDirty = false;
        }

        // Update game state and UI in the render/UI layer
        this.parkingJudge.update(dt);
        const input = this.input.getInput();
        this.gameState.update(this.parkingJudge, input, dt);
        this.hud.update(this.parkingJudge);

        // Update coaching overlays (trajectory, ideal guide, proximity sensors).
        if (!this.replayPlayer.isPlaying()) {
            this.coachingOverlays.update(this.vehicle, this.parkingJudge, dt);
        }

        const parked = this.parkingJudge.isParked();
        if (parked && !this.wasParked) {
            this.replayRecorder.stop();
            this.gameState.finishAttempt(this.parkingJudge);
        }
        this.wasParked = parked;

        // Render
        this.updateVisuals();

        if (!this.replayPlayer.isPlaying()) {
            this.effects.update(this.vehicle, dt);
        }

        this.scene.render();
    }

    updatePhysics(dt) {
        const input = this.input.getInput();

        if (input.reset) {
            this.vehicle.reset();
            this.effects.clear();
            this.parkingJudge.clearCollisions();
            this.gameState.startAttempt(this.gameState.mode);
            this.replayRecorder.clear();
            this.replayRecorder.start();
            if (this.stopReplayCore()) {
                this.replayHudDirty = true;
            }
            this.coachingOverlays.setVisible(true);
            this.wasParked = false;
        }

        // S: brake and reverse; W: throttle forward
        const throttle = input.throttle - input.brake;
        this.vehicle.setThrottle(throttle);
        this.vehicle.setBrake(input.brake);
        this.vehicle.setSteering(input.steer);
        this.vehicle.update(dt);

        this.world.step(dt);

        // Record the current physics state at a fixed timestep.
        this.replayRecorder.record(
            this.vehicle.getChassisBody(),
            this.vehicle.getVehicle(),
            dt
        );
    }

    updateVisuals() {
        if (this.replayPlayer.isPlaying()) {
            // Ghost car and cinematic camera are driven by the replay player.
            return;
        }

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

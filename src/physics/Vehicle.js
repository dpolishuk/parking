import * as CANNON from 'cannon-es';
import { FIXED_DT } from './World.js';

// Constants
const MODE_STARTS = {
    parallel: { position: { x: 0, y: 1.0, z: 6 }, quaternion: new CANNON.Quaternion(0, 0, 0, 1) },
    perpendicular: { position: { x: 0, y: 1.0, z: 10 }, quaternion: new CANNON.Quaternion(0, 0, 0, 1) },
};

export const CHASSIS_WIDTH = 1.8;
export const CHASSIS_HEIGHT = 1.5;
export const CHASSIS_LENGTH = 4.4;
export const CHASSIS_MASS = 1500;

export const WHEEL_RADIUS = 0.35;
export const WHEEL_WIDTH = 0.25;
export const WHEEL_MASS = 20;

export const MAX_ENGINE_FORCE = 1500;
export const MAX_BRAKE_FORCE = 1000;
export const MAX_STEER_ANGLE = 0.5;
export const STEER_SPEED = 0.04;

export const WHEEL_INDICES = {
    FRONT_LEFT: 0,
    FRONT_RIGHT: 1,
    REAR_LEFT: 2,
    REAR_RIGHT: 3,
};

export class Vehicle {
    constructor(worldInstance, startPosition = { x: 0, y: 1.0, z: 0 }) {
        this.world = worldInstance;

        // Chassis body
        const chassisShape = new CANNON.Box(
            new CANNON.Vec3(CHASSIS_LENGTH / 2, CHASSIS_HEIGHT / 2, CHASSIS_WIDTH / 2)
        );
        this.chassisBody = new CANNON.Body({
            mass: CHASSIS_MASS,
            material: this.world.defaultMaterial,
        });
        this.chassisBody.addShape(chassisShape);
        this.chassisBody.position.set(startPosition.x, startPosition.y, startPosition.z);
        this.chassisBody.angularDamping = 0.5;

        // Raycast vehicle
        this.vehicle = new CANNON.RaycastVehicle({
            chassisBody: this.chassisBody,
            indexRightAxis: 2,  // z-axis is width/ right in our model
            indexUpAxis: 1,     // y-axis is up
            indexForwardAxis: 0, // x-axis is length/ forward
        });

        this.addWheels();
        this.vehicle.addToWorld(this.world.getWorld());

        // Input state
        this.targetThrottle = 0;
        this.targetBrake = 0;
        this.targetSteer = 0;
        this.currentSteer = 0;

        this.startPosition = { ...startPosition };
        this.startQuaternion = this.chassisBody.quaternion.clone();
    }

    addWheels() {
        const wheelOptions = {
            radius: WHEEL_RADIUS,
            directionLocal: new CANNON.Vec3(0, -1, 0),
            suspensionStiffness: 30,
            suspensionRestLength: 0.3,
            dampingRelaxation: 4,
            dampingCompression: 4,
            frictionSlip: 1.4,
            rollInfluence: 0.01,
            axleLocal: new CANNON.Vec3(0, 0, 1),
            chassisConnectionPointLocal: new CANNON.Vec3(0, -0.2, 0),
            maxSuspensionTravel: 0.3,
            customSlidingRotationalSpeed: -30,
            useCustomSlidingRotationalSpeed: true,
        };

        const wheelBase = 2.8;
        const trackWidth = CHASSIS_WIDTH - 0.2;

        // Front-left
        this.vehicle.addWheel({
            ...wheelOptions,
            chassisConnectionPointLocal: new CANNON.Vec3(wheelBase / 2, -0.2, trackWidth / 2),
        });

        // Front-right
        this.vehicle.addWheel({
            ...wheelOptions,
            chassisConnectionPointLocal: new CANNON.Vec3(wheelBase / 2, -0.2, -trackWidth / 2),
        });

        // Rear-left
        this.vehicle.addWheel({
            ...wheelOptions,
            chassisConnectionPointLocal: new CANNON.Vec3(-wheelBase / 2, -0.2, trackWidth / 2),
        });

        // Rear-right
        this.vehicle.addWheel({
            ...wheelOptions,
            chassisConnectionPointLocal: new CANNON.Vec3(-wheelBase / 2, -0.2, -trackWidth / 2),
        });
    }

    setMode(mode) {
        const start = MODE_STARTS[mode];
        if (!start) {
            throw new Error(`Unknown vehicle mode: ${mode}`);
        }
        this.startPosition = { ...start.position };
        this.startQuaternion = start.quaternion.clone();
    }

    setThrottle(value) {
        // value expected in [-1, 1]
        this.targetThrottle = Math.max(-1, Math.min(1, value));
    }

    setBrake(value) {
        // value expected in [0, 1]
        this.targetBrake = Math.max(0, Math.min(1, value));
    }

    setSteering(value) {
        // value expected in [-1, 1]
        this.targetSteer = Math.max(-1, Math.min(1, value));
    }

    update(dt) {
        // Update steering with rate limit scaled by timestep.
        const steerDiff = this.targetSteer - this.currentSteer;
        const step = STEER_SPEED * (dt / FIXED_DT);
        if (Math.abs(steerDiff) <= step) {
            this.currentSteer = this.targetSteer;
        } else {
            this.currentSteer += Math.sign(steerDiff) * step;
        }
        this.currentSteer = Math.max(-1, Math.min(1, this.currentSteer));

        // Expose normalized steering on the raycast vehicle so coaching overlays
        // and the HUD steering wheel can read it without reaching into the wrapper.
        this.vehicle.currentSteer = this.currentSteer;

        const steerAngle = this.currentSteer * MAX_STEER_ANGLE;

        // Engine force to rear wheels (rear-wheel drive)
        const engineForce = this.targetThrottle * MAX_ENGINE_FORCE;
        this.vehicle.applyEngineForce(engineForce, WHEEL_INDICES.REAR_LEFT);
        this.vehicle.applyEngineForce(engineForce, WHEEL_INDICES.REAR_RIGHT);

        // Brake to all wheels
        const brakeForce = this.targetBrake * MAX_BRAKE_FORCE;
        this.vehicle.setBrake(brakeForce, WHEEL_INDICES.FRONT_LEFT);
        this.vehicle.setBrake(brakeForce, WHEEL_INDICES.FRONT_RIGHT);
        this.vehicle.setBrake(brakeForce, WHEEL_INDICES.REAR_LEFT);
        this.vehicle.setBrake(brakeForce, WHEEL_INDICES.REAR_RIGHT);

        // Steering to front wheels
        this.vehicle.setSteeringValue(steerAngle, WHEEL_INDICES.FRONT_LEFT);
        this.vehicle.setSteeringValue(steerAngle, WHEEL_INDICES.FRONT_RIGHT);

        // Update wheel transforms (needed before rendering)
        this.vehicle.updateVehicle(dt);
    }

    reset() {
        // Reset chassis transform and velocities
        this.chassisBody.position.set(this.startPosition.x, this.startPosition.y, this.startPosition.z);
        this.chassisBody.quaternion.copy(this.startQuaternion);
        this.chassisBody.velocity.set(0, 0, 0);
        this.chassisBody.angularVelocity.set(0, 0, 0);
        this.chassisBody.wakeUp();

        // Reset inputs
        this.targetThrottle = 0;
        this.targetBrake = 0;
        this.targetSteer = 0;
        this.currentSteer = 0;

        // Reset wheel states
        for (const wheel of this.vehicle.wheelInfos) {
            wheel.rotationValue = 0;
            wheel.deltaRotation = 0;
            wheel.suspensionLength = wheel.suspensionRestLength;
            wheel.clippedContactPoint = false;
        }
    }

    getChassisBody() {
        return this.chassisBody;
    }

    getVehicle() {
        return this.vehicle;
    }

    getCurrentSpeedKmh() {
        // chassisBody.velocity is in m/s
        return this.chassisBody.velocity.length() * 3.6;
    }
}

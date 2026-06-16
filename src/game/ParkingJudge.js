import * as THREE from 'three';
import { CHASSIS_LENGTH, CHASSIS_WIDTH } from '../physics/Vehicle.js';

const COLLISION_WINDOW_MS = 2000;

export class ParkingJudge {
    constructor(parkingScene, vehicle, world) {
        this.parkingScene = parkingScene;
        this.vehicle = vehicle;
        this.world = world;

        this.targetZone = null;
        this.distanceToTarget = Infinity;
        this.angleError = Infinity;
        this.isInTargetZone = false;
        this.isSpeedNearZero = true;

        this.collisionDetected = false;
        this.lastCollisionTime = 0;
        this.totalCollisions = 0;

        this.halfLength = CHASSIS_LENGTH / 2;
        this.halfWidth = CHASSIS_WIDTH / 2;

        this._onCollide = this._onCollide.bind(this);
        this.vehicle.getChassisBody().addEventListener('collide', this._onCollide);

        this.refreshTargetZone();
    }

    _onCollide(e) {
        const other = e.body;
        if (other === this.world.groundBody) return;
        this.recordCollision();
    }

    recordCollision() {
        const now = performance.now();
        if (!this.collisionDetected) {
            this.totalCollisions += 1;
        }
        this.collisionDetected = true;
        this.lastCollisionTime = now;
    }

    clearCollisions() {
        this.collisionDetected = false;
        this.lastCollisionTime = 0;
        this.totalCollisions = 0;
    }

    refreshTargetZone() {
        if (this.parkingScene) {
            this.targetZone = this.parkingScene.targetZone;
        }
    }

    update(dt) {
        this._updateCollisionTimeout();
        this._updateTargetState();
    }

    _updateCollisionTimeout() {
        if (this.collisionDetected && performance.now() - this.lastCollisionTime > COLLISION_WINDOW_MS) {
            this.collisionDetected = false;
        }
    }

    _updateTargetState() {
        const body = this.vehicle.getChassisBody();
        const carPos = body.position;
        const carQuat = body.quaternion;

        this.isSpeedNearZero = this.vehicle.getCurrentSpeedKmh() < 1;

        if (!this.targetZone) {
            this.distanceToTarget = Infinity;
            this.angleError = Infinity;
            this.isInTargetZone = false;
            return;
        }

        const targetPos = new THREE.Vector3();
        this.targetZone.getWorldPosition(targetPos);

        const dx = carPos.x - targetPos.x;
        const dz = carPos.z - targetPos.z;
        this.distanceToTarget = Math.sqrt(dx * dx + dz * dz);

        const carYaw = this._yawFromQuaternion(carQuat);
        const targetYaw = this._yawFromQuaternion(this.targetZone.quaternion);
        let error = Math.abs(carYaw - targetYaw);
        error = Math.min(error, 2 * Math.PI - error);
        this.angleError = error;

        this.isInTargetZone = this._computeIsInTargetZone(carPos, carYaw, targetPos);
    }

    _yawFromQuaternion(q) {
        // q may be a CANNON.Quaternion or THREE.Quaternion; both have x,y,z,w.
        const sinYaw = 2 * (q.w * q.y - q.z * q.x);
        const cosYaw = 1 - 2 * (q.y * q.y + q.z * q.z);
        return Math.atan2(sinYaw, cosYaw);
    }

    _computeIsInTargetZone(carPos, carYaw, targetPos) {
        const params = this.targetZone.geometry.parameters;
        const targetHalfWidth = params.width / 2;
        const targetHalfDepth = params.height / 2;
        const margin = 0.1;

        const cosYaw = Math.cos(carYaw);
        const sinYaw = Math.sin(carYaw);

        const corners = [
            { x: this.halfLength, z: this.halfWidth },
            { x: this.halfLength, z: -this.halfWidth },
            { x: -this.halfLength, z: this.halfWidth },
            { x: -this.halfLength, z: -this.halfWidth },
        ];

        let insideCount = 0;
        for (const c of corners) {
            const wx = carPos.x + c.x * cosYaw - c.z * sinYaw;
            const wz = carPos.z + c.x * sinYaw + c.z * cosYaw;

            const insideX = Math.abs(wx - targetPos.x) <= targetHalfWidth - margin;
            const insideZ = Math.abs(wz - targetPos.z) <= targetHalfDepth - margin;
            if (insideX && insideZ) {
                insideCount += 1;
            }
        }

        // "Mostly inside" means at least three of four corners are within the zone.
        return insideCount >= 3;
    }

    _isTargetZoneParallel() {
        if (!this.targetZone || !this.targetZone.geometry) return true;
        const params = this.targetZone.geometry.parameters;
        // Parallel zones are long along the driving direction (X); perpendicular zones are deep along Z.
        return params.width > params.height;
    }

    _isNearTarget() {
        if (!this.targetZone) return false;
        const distanceThreshold = this._isTargetZoneParallel() ? 4.0 : 3.0;
        return this.distanceToTarget < distanceThreshold && this.angleError < 0.4;
    }

    getStatus() {
        if (this.collisionDetected) return 'collision';
        if (this.isParked()) return 'parked';
        if (this._isNearTarget()) return 'near_target';
        return 'not_parked';
    }

    isParked() {
        if (!this.targetZone) return false;
        if (this.collisionDetected) return false;
        if (!this.isSpeedNearZero) return false;
        if (!this.isInTargetZone) return false;

        const distanceThreshold = this._isTargetZoneParallel() ? 1.5 : 1.0;
        return this.distanceToTarget < distanceThreshold && this.angleError < 0.2;
    }

    getDistanceToTarget() {
        return this.distanceToTarget;
    }

    getAngleError() {
        return this.angleError;
    }

    hasCollision() {
        return this.collisionDetected;
    }

    getTotalCollisions() {
        return this.totalCollisions;
    }
}

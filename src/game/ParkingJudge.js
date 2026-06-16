import * as THREE from 'three';

export class ParkingJudge {
    constructor(scene) {
        this.targetZone = null;
        this.distanceToTarget = Infinity;
        this.angleError = Infinity;
        this.refreshTargetZone(scene);
    }

    refreshTargetZone(scene) {
        if (!scene) return;
        this.targetZone = scene.getObjectByProperty('isTargetZone', true);
    }

    update(carPosition, carQuaternion) {
        if (!this.targetZone) {
            this.distanceToTarget = Infinity;
            this.angleError = Infinity;
            return;
        }

        const targetPosition = new THREE.Vector3();
        this.targetZone.getWorldPosition(targetPosition);
        this.distanceToTarget = carPosition.distanceTo(targetPosition);

        // Extract yaw from quaternions (around Y axis)
        const carYaw = new THREE.Euler().setFromQuaternion(carQuaternion, 'YXZ').y;
        const targetYaw = new THREE.Euler().setFromQuaternion(this.targetZone.quaternion, 'YXZ').y;

        let error = Math.abs(carYaw - targetYaw);
        error = Math.min(error, 2 * Math.PI - error);
        this.angleError = error;
    }

    getDistanceToTarget() {
        return this.distanceToTarget;
    }

    getAngleError() {
        return this.angleError;
    }
}

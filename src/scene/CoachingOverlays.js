import * as THREE from 'three';
import { CHASSIS_LENGTH, CHASSIS_WIDTH, CHASSIS_HEIGHT, MAX_STEER_ANGLE } from '../physics/Vehicle.js';

// Visual coaching aids rendered as 3D overlays in the scene.
const TRAJECTORY_STEPS = 60;
const TRAJECTORY_STEP_DT = 0.05;
const TRAJECTORY_COLOR = 0x00ffff;
const SENSOR_RANGE = 5.0;
const SENSOR_COLORS = {
    clear: 0x22c55e,
    caution: 0xfacc15,
    danger: 0xef4444,
};

export class CoachingOverlays {
    constructor(scene) {
        this.scene = scene;
        this.visible = true;

        this.targetZone = null;
        this.obstacles = [];

        this.raycaster = new THREE.Raycaster();
        this.raycaster.far = SENSOR_RANGE;

        this._buildTrajectory();
        this._buildIdealGuide();
        this._buildProximitySensors();

        this._dummyV3 = new THREE.Vector3();
        this._dummyQuat = new THREE.Quaternion();
    }

    _buildTrajectory() {
        const geometry = new THREE.BufferGeometry();
        const positions = new Float32Array(TRAJECTORY_STEPS * 3);
        geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
        geometry.setDrawRange(0, 0);

        const material = new THREE.LineBasicMaterial({
            color: TRAJECTORY_COLOR,
            transparent: true,
            opacity: 0.75,
            linewidth: 2,
        });

        this.trajectoryLine = new THREE.Line(geometry, material);
        this.trajectoryLine.frustumCulled = false;
        this.scene.add(this.trajectoryLine);
    }

    _buildIdealGuide() {
        const geometry = new THREE.BoxGeometry(CHASSIS_LENGTH, CHASSIS_HEIGHT, CHASSIS_WIDTH);
        const material = new THREE.MeshBasicMaterial({
            color: 0x22c55e,
            transparent: true,
            opacity: 0.18,
            depthWrite: false,
        });

        this.idealGuide = new THREE.Mesh(geometry, material);
        this.idealGuide.visible = false;
        this.scene.add(this.idealGuide);
    }

    _buildProximitySensors() {
        // Four sensor rays: forward, right, backward, left in chassis-local space.
        this.sensorDirections = [
            new THREE.Vector3(1, 0, 0),
            new THREE.Vector3(0, 0, 1),
            new THREE.Vector3(-1, 0, 0),
            new THREE.Vector3(0, 0, -1),
        ];

        this.sensorLines = this.sensorDirections.map(() => {
            const geometry = new THREE.BufferGeometry();
            const positions = new Float32Array(2 * 3);
            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));

            const material = new THREE.LineBasicMaterial({
                color: SENSOR_COLORS.clear,
                transparent: true,
                opacity: 0.85,
                linewidth: 2,
            });

            const line = new THREE.Line(geometry, material);
            line.frustumCulled = false;
            this.scene.add(line);
            return line;
        });
    }

    setTargetZone(targetZone) {
        this.targetZone = targetZone;
        this.idealGuide.visible = this.visible && !!targetZone;
    }

    setObstacles(obstacleMeshes) {
        this.obstacles = obstacleMeshes || [];
    }

    setVisible(visible) {
        this.visible = visible;
        this.trajectoryLine.visible = visible;
        this.idealGuide.visible = visible && !!this.targetZone;
        this.sensorLines.forEach((line) => {
            line.visible = visible;
        });
    }

    update(vehicle, judge, dt) {
        if (!vehicle || !judge) return;

        const chassisBody = vehicle.getChassisBody();
        const raycastVehicle = vehicle.getVehicle();

        this._updateTrajectory(chassisBody, raycastVehicle);
        this._updateIdealGuide();
        this._updateProximitySensors(chassisBody);
    }

    _updateTrajectory(chassisBody, raycastVehicle) {
        const positions = this.trajectoryLine.geometry.attributes.position.array;

        const carPos = new THREE.Vector3(
            chassisBody.position.x,
            chassisBody.position.y,
            chassisBody.position.z
        );
        const carQuat = new THREE.Quaternion(
            chassisBody.quaternion.x,
            chassisBody.quaternion.y,
            chassisBody.quaternion.z,
            chassisBody.quaternion.w
        );

        const yaw = this._yawFromQuaternion(carQuat);
        const steer = raycastVehicle.currentSteer || 0;
        const steerAngle = steer * MAX_STEER_ANGLE;

        // Signed speed along the car's forward axis (m/s).
        const forward = new THREE.Vector3(1, 0, 0).applyQuaternion(carQuat);
        const velocity = new THREE.Vector3(
            chassisBody.velocity.x,
            chassisBody.velocity.y,
            chassisBody.velocity.z
        );
        const signedSpeed = velocity.dot(forward);

        // Kinematic bicycle model prediction.
        const wheelBase = 2.8;
        let x = carPos.x;
        let z = carPos.z;
        let currentYaw = yaw;

        let drawn = 0;
        for (let i = 0; i < TRAJECTORY_STEPS; i++) {
            if (Math.abs(signedSpeed) < 0.1) break;

            const tanSteer = Math.tan(steerAngle);
            const curvature = (signedSpeed / Math.max(wheelBase, 0.1)) * tanSteer;
            currentYaw += curvature * TRAJECTORY_STEP_DT;

            const step = signedSpeed * TRAJECTORY_STEP_DT;
            x += Math.cos(currentYaw) * step;
            z += Math.sin(currentYaw) * step;

            positions[i * 3] = x;
            positions[i * 3 + 1] = 0.05;
            positions[i * 3 + 2] = z;
            drawn++;
        }

        this.trajectoryLine.geometry.setDrawRange(0, drawn);
        this.trajectoryLine.geometry.attributes.position.needsUpdate = true;
        this.trajectoryLine.visible = this.visible && drawn > 1;
    }

    _updateIdealGuide() {
        if (!this.targetZone) {
            this.idealGuide.visible = false;
            return;
        }

        const targetPos = new THREE.Vector3();
        this.targetZone.getWorldPosition(targetPos);

        this.idealGuide.position.set(targetPos.x, CHASSIS_HEIGHT / 2 + 0.05, targetPos.z);
        this.idealGuide.quaternion.copy(this.targetZone.quaternion);
        this.idealGuide.visible = this.visible;
    }

    _updateProximitySensors(chassisBody) {
        const origin = new THREE.Vector3(
            chassisBody.position.x,
            chassisBody.position.y,
            chassisBody.position.z
        );
        const carQuat = new THREE.Quaternion(
            chassisBody.quaternion.x,
            chassisBody.quaternion.y,
            chassisBody.quaternion.z,
            chassisBody.quaternion.w
        );

        const positions = [
            { x: CHASSIS_LENGTH / 2, z: 0 },
            { x: 0, z: CHASSIS_WIDTH / 2 },
            { x: -CHASSIS_LENGTH / 2, z: 0 },
            { x: 0, z: -CHASSIS_WIDTH / 2 },
        ];

        this.sensorLines.forEach((line, i) => {
            const localOffset = positions[i];
            const localDir = this.sensorDirections[i];

            const offset = this._dummyV3.set(localOffset.x, 0, localOffset.z).applyQuaternion(carQuat);
            const rayOrigin = origin.clone().add(offset);
            const direction = localDir.clone().applyQuaternion(carQuat);

            this.raycaster.set(rayOrigin, direction);
            const hits = this.raycaster.intersectObjects(this.obstacles, false);

            let distance = SENSOR_RANGE;
            if (hits.length > 0) {
                distance = Math.min(hits[0].distance, SENSOR_RANGE);
            }

            const endPoint = rayOrigin.clone().add(direction.multiplyScalar(distance));

            const linePositions = line.geometry.attributes.position.array;
            linePositions[0] = rayOrigin.x;
            linePositions[1] = 0.15;
            linePositions[2] = rayOrigin.z;
            linePositions[3] = endPoint.x;
            linePositions[4] = 0.15;
            linePositions[5] = endPoint.z;
            line.geometry.attributes.position.needsUpdate = true;

            let color = SENSOR_COLORS.clear;
            if (distance < 1.5) {
                color = SENSOR_COLORS.danger;
            } else if (distance < 3.0) {
                color = SENSOR_COLORS.caution;
            }
            line.material.color.setHex(color);
            line.visible = this.visible;
        });
    }

    _yawFromQuaternion(q) {
        const sinYaw = 2 * (q.w * q.y - q.z * q.x);
        const cosYaw = 1 - 2 * (q.y * q.y + q.z * q.z);
        return Math.atan2(sinYaw, cosYaw);
    }

    dispose() {
        this.scene.remove(this.trajectoryLine);
        this.trajectoryLine.geometry.dispose();
        this.trajectoryLine.material.dispose();

        this.scene.remove(this.idealGuide);
        this.idealGuide.geometry.dispose();
        this.idealGuide.material.dispose();

        this.sensorLines.forEach((line) => {
            this.scene.remove(line);
            line.geometry.dispose();
            line.material.dispose();
        });
    }
}

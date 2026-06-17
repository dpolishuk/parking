import * as THREE from 'three';

export const CameraPresets = {
    topDown: {
        apply(camera, carPosition) {
            const target = carPosition.clone();
            camera.position.set(target.x, target.y + 18, target.z);
            camera.lookAt(target);
        },
    },
    side: {
        apply(camera, carPosition, carQuaternion) {
            // View from the left side of the car, slightly elevated.
            const offset = new THREE.Vector3(0, 4, -10);
            offset.applyQuaternion(carQuaternion);
            camera.position.copy(carPosition).add(offset);

            const target = carPosition.clone().add(
                new THREE.Vector3(2, 0.5, 0).applyQuaternion(carQuaternion)
            );
            camera.lookAt(target);
        },
    },
    driverPOV: {
        apply(camera, carPosition, carQuaternion) {
            // Driver's seat eye position, looking forward through the windshield.
            const offset = new THREE.Vector3(0.4, 1.4, 0.35);
            offset.applyQuaternion(carQuaternion);
            camera.position.copy(carPosition).add(offset);

            const target = carPosition.clone().add(
                new THREE.Vector3(10, 1.0, 0.35).applyQuaternion(carQuaternion)
            );
            camera.lookAt(target);
        },
    },
};

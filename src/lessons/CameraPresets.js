import * as THREE from 'three';

/**
 * Named camera presets for the practice scene.
 *
 * Each preset is an object with an apply() method that positions and orients
 * the camera relative to the car.
 */
export const CameraPresets = {
    topDown: {
        /**
         * Look straight down at the car.
         * @param {THREE.PerspectiveCamera} camera
         * @param {THREE.Vector3} carPosition
         */
        apply(camera, carPosition) {
            const target = carPosition.clone();
            camera.position.set(target.x, target.y + 18, target.z);
            camera.lookAt(target);
        },
    },
    side: {
        /**
         * View from the left side of the car, slightly elevated.
         * @param {THREE.PerspectiveCamera} camera
         * @param {THREE.Vector3} carPosition
         * @param {THREE.Quaternion} carQuaternion
         */
        apply(camera, carPosition, carQuaternion) {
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
        /**
         * Driver's seat eye position, looking forward through the windshield.
         * @param {THREE.PerspectiveCamera} camera
         * @param {THREE.Vector3} carPosition
         * @param {THREE.Quaternion} carQuaternion
         */
        apply(camera, carPosition, carQuaternion) {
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

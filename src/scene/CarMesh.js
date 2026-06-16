import * as THREE from 'three';

export class CarMesh {
    constructor() {
        this.mesh = new THREE.Group();

        // Chassis
        const chassisGeo = new THREE.BoxGeometry(4.4, 1.5, 1.8);
        const chassisMat = new THREE.MeshStandardMaterial({
            color: 0x3b82f6,
            metalness: 0.5,
            roughness: 0.3,
        });
        this.chassis = new THREE.Mesh(chassisGeo, chassisMat);
        this.chassis.position.y = 0.75;
        this.chassis.castShadow = true;
        this.chassis.receiveShadow = true;
        this.mesh.add(this.chassis);

        // Cabin (simple detail)
        const cabinGeo = new THREE.BoxGeometry(2.2, 0.6, 1.4);
        const cabinMat = new THREE.MeshStandardMaterial({
            color: 0x1e293b,
            roughness: 0.2,
            metalness: 0.1,
        });
        const cabin = new THREE.Mesh(cabinGeo, cabinMat);
        cabin.position.set(-0.2, 1.5, 0);
        cabin.castShadow = true;
        this.mesh.add(cabin);

        // Wheels
        const wheelGeo = new THREE.CylinderGeometry(0.35, 0.35, 0.25, 24);
        // Rotate geometry so cylinder axis aligns with Z (wheel axle)
        wheelGeo.rotateX(Math.PI / 2);

        const wheelMat = new THREE.MeshStandardMaterial({
            color: 0x111111,
            roughness: 0.8,
        });

        this.wheels = [];
        for (let i = 0; i < 4; i++) {
            const wheel = new THREE.Mesh(wheelGeo, wheelMat);
            wheel.castShadow = true;
            this.mesh.add(wheel);
            this.wheels.push(wheel);
        }
    }

    update(chassisBody, vehicle) {
        // Sync chassis transform
        this.mesh.position.copy(chassisBody.position);
        this.mesh.quaternion.copy(chassisBody.quaternion);

        // Sync wheel transforms from raycast vehicle
        for (let i = 0; i < this.wheels.length; i++) {
            const wheelInfo = vehicle.wheelInfos[i];
            const wheelMesh = this.wheels[i];

            // Cannon-es stores wheel world transform as position and quaternion (via the wheelInfo worldTransform)
            // Access the transform helper
            const transform = wheelInfo.worldTransform;
            wheelMesh.position.copy(transform.position);
            wheelMesh.quaternion.copy(transform.quaternion);
        }
    }

    setVisible(visible) {
        this.mesh.visible = visible;
    }

    getMesh() {
        return this.mesh;
    }
}

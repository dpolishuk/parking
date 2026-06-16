import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { CarMesh } from './CarMesh.js';

// Physics dimensions the visual model must match.
const TARGET_LENGTH = 4.4;
const TARGET_WIDTH = 1.8;

// The procedural GLB wheels are cylinders with their natural axis along local Y,
// while the Cannon-es RaycastVehicle wheels roll around the car's Z (width) axis.
// Applying a -90 degree rotation around the wheel mesh's local X axis aligns
// local Y with world Z, so the wheel rolls and steers correctly.
const WHEEL_AXIS_OFFSET = new THREE.Quaternion().setFromAxisAngle(
    new THREE.Vector3(1, 0, 0),
    -Math.PI / 2
);

export class CarModel {
    constructor() {
        this.mesh = new THREE.Group();
        this.loaded = false;
        this.chassis = null;
        this.wheels = [];
        this.placeholder = null;
    }

    async load() {
        console.log('Loading car model...');
        const loader = new GLTFLoader();

        try {
            const gltf = await loader.loadAsync('assets/models/car_sedan.glb');
            const root = gltf.scene;

            // Enable shadows on every mesh in the model.
            root.traverse((child) => {
                if (child.isMesh) {
                    child.castShadow = true;
                    child.receiveShadow = true;
                }
            });

            this.chassis = root.getObjectByName('Chassis') || root;
            this.applyClearcoat(root);
            this.scaleToPhysics(root);

            this.wheels = [
                root.getObjectByName('WheelFL'),
                root.getObjectByName('WheelFR'),
                root.getObjectByName('WheelRL'),
                root.getObjectByName('WheelRR'),
            ];

            const missing = this.wheels.map((w, i) => (w ? null : i)).filter((i) => i !== null);
            if (missing.length > 0) {
                console.warn(`CarModel: missing named wheel meshes for indices ${missing.join(', ')}`);
            }

            this.mesh.add(root);
            this.loaded = true;
            console.log('Car model loaded.');
        } catch (err) {
            console.warn('Failed to load car model; falling back to placeholder.', err);
            this.usePlaceholder();
        }
    }

    usePlaceholder() {
        this.placeholder = new CarMesh();
        const placeholderMesh = this.placeholder.getMesh();
        // Reset the placeholder's own transform; it is driven by this.mesh.
        placeholderMesh.position.set(0, 0, 0);
        placeholderMesh.quaternion.identity();
        this.mesh.add(placeholderMesh);
        this.chassis = this.placeholder.chassis;
        this.wheels = this.placeholder.wheels;
        this.loaded = true;
    }

    applyClearcoat(node) {
        node.traverse((child) => {
            if (!child.isMesh || !child.material) return;

            const old = child.material;
            const material = new THREE.MeshPhysicalMaterial({
                color: old.color,
                map: old.map,
                metalness: 0.6,
                roughness: 0.2,
                clearcoat: 1.0,
                clearcoatRoughness: 0.1,
            });
            child.material = material;
        });
    }

    scaleToPhysics(root) {
        const box = new THREE.Box3().setFromObject(this.chassis);
        const size = new THREE.Vector3();
        box.getSize(size);

        if (size.x === 0 || size.z === 0) {
            root.scale.setScalar(1);
            return;
        }

        const scale = Math.min(TARGET_LENGTH / size.x, TARGET_WIDTH / size.z);
        root.scale.setScalar(scale);
    }

    update(chassisBody, vehicle) {
        if (!this.loaded) return;

        // Copy Cannon-es chassis transform to the Three.js root group.
        // CANNON Vec3/Quaternion must be converted to THREE types before use.
        this.mesh.position.set(
            chassisBody.position.x,
            chassisBody.position.y,
            chassisBody.position.z
        );
        this.mesh.quaternion.set(
            chassisBody.quaternion.x,
            chassisBody.quaternion.y,
            chassisBody.quaternion.z,
            chassisBody.quaternion.w
        );

        this.mesh.updateMatrixWorld(true);

        // Sync the four wheels from the raycast vehicle's world transforms.
        for (let i = 0; i < this.wheels.length; i++) {
            const wheelMesh = this.wheels[i];
            if (!wheelMesh) continue;

            const wheelInfo = vehicle.wheelInfos[i];
            const transform = wheelInfo.worldTransform;

            // Convert CANNON world transform to THREE world transform.
            const wheelWorldPos = new THREE.Vector3(
                transform.position.x,
                transform.position.y,
                transform.position.z
            );
            const wheelWorldQuat = new THREE.Quaternion(
                transform.quaternion.x,
                transform.quaternion.y,
                transform.quaternion.z,
                transform.quaternion.w
            );

            // Apply the documented local axis offset so the mesh rolls correctly.
            wheelWorldQuat.multiply(WHEEL_AXIS_OFFSET);

            // Wheels are children of the loaded model root (or the placeholder).
            // Convert the physics world transform into the wheel's parent local space.
            const parent = wheelMesh.parent;
            parent.worldToLocal(wheelWorldPos);

            const parentWorldQuat = new THREE.Quaternion();
            parent.getWorldQuaternion(parentWorldQuat);

            wheelMesh.position.copy(wheelWorldPos);
            wheelMesh.quaternion.copy(parentWorldQuat.invert().multiply(wheelWorldQuat));
        }
    }

    setVisible(visible) {
        this.mesh.visible = visible;
    }

    makeGhostly() {
        this.mesh.traverse((child) => {
            if (child.isMesh && child.material) {
                const material = child.material.clone();
                material.transparent = true;
                material.opacity = 0.5;
                material.emissive = new THREE.Color(0x00aaff);
                material.emissiveIntensity = 0.4;
                child.material = material;
            }
        });
    }

    getMesh() {
        return this.mesh;
    }
}

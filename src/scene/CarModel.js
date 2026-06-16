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

// Headlight / taillight positions in chassis-local space (X forward, Y up, Z right).
const HEADLIGHT_LEFT = new THREE.Vector3(2.15, 0.65, 0.7);
const HEADLIGHT_RIGHT = new THREE.Vector3(2.15, 0.65, -0.7);
const TAILLIGHT_LEFT = new THREE.Vector3(-2.15, 0.65, 0.7);
const TAILLIGHT_RIGHT = new THREE.Vector3(-2.15, 0.65, -0.7);
const HEADLIGHT_TARGET_OFFSET = new THREE.Vector3(10, 0.5, 0);

export class CarModel {
    constructor() {
        this.mesh = new THREE.Group();
        this.loaded = false;
        this.chassis = null;
        this.wheels = [];
        this.placeholder = null;
        this.lightsGroup = null;
        this.headlights = [];
        this.taillights = [];
        this.headlightTargets = [];
        this.lightsOn = true;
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
            this.buildLights();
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
        this.buildLights();
        this.loaded = true;
    }

    applyClearcoat(node) {
        const disposedMaterials = new Set();
        node.traverse((child) => {
            if (!child.isMesh || !child.material) return;

            // Only apply clearcoat to body paint meshes.
            const isBodyPaint =
                child.name === 'Chassis' ||
                (child.material.name && /paint|body|chassis/i.test(child.material.name));
            if (!isBodyPaint) return;

            const old = child.material;
            if (!disposedMaterials.has(old)) {
                old.dispose();
                disposedMaterials.add(old);
            }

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

    buildLights() {
        this.lightsGroup = new THREE.Group();
        this.lightsGroup.name = 'car-lights';

        const headlightMat = new THREE.MeshBasicMaterial({
            color: 0xfffee0,
            transparent: true,
            opacity: 0.9,
        });
        const taillightMat = new THREE.MeshBasicMaterial({
            color: 0xff0000,
            transparent: true,
            opacity: 0.85,
        });

        const headlightPlaneGeo = new THREE.PlaneGeometry(0.35, 0.25);
        const taillightPlaneGeo = new THREE.PlaneGeometry(0.3, 0.2);

        // Headlight meshes face forward (+X), so rotate around Y by +90 deg.
        const headlightRot = new THREE.Euler(0, Math.PI / 2, 0);

        // Taillight meshes face backward (-X), so rotate around Y by -90 deg.
        const taillightRot = new THREE.Euler(0, -Math.PI / 2, 0);

        const leftHeadMesh = new THREE.Mesh(headlightPlaneGeo, headlightMat.clone());
        leftHeadMesh.position.copy(HEADLIGHT_LEFT);
        leftHeadMesh.rotation.copy(headlightRot);
        this.lightsGroup.add(leftHeadMesh);

        const rightHeadMesh = new THREE.Mesh(headlightPlaneGeo, headlightMat.clone());
        rightHeadMesh.position.copy(HEADLIGHT_RIGHT);
        rightHeadMesh.rotation.copy(headlightRot);
        this.lightsGroup.add(rightHeadMesh);

        const leftTailMesh = new THREE.Mesh(taillightPlaneGeo, taillightMat.clone());
        leftTailMesh.position.copy(TAILLIGHT_LEFT);
        leftTailMesh.rotation.copy(taillightRot);
        this.lightsGroup.add(leftTailMesh);

        const rightTailMesh = new THREE.Mesh(taillightPlaneGeo, taillightMat.clone());
        rightTailMesh.position.copy(TAILLIGHT_RIGHT);
        rightTailMesh.rotation.copy(taillightRot);
        this.lightsGroup.add(rightTailMesh);

        // SpotLight beams
        const headlightConfig = {
            color: 0xfffee0,
            intensity: 80,
            distance: 40,
            angle: 0.5,
            penumbra: 0.3,
            decay: 1.5,
            castShadow: false,
        };

        [HEADLIGHT_LEFT, HEADLIGHT_RIGHT].forEach((pos, index) => {
            const spot = new THREE.SpotLight(headlightConfig.color, headlightConfig.intensity);
            spot.distance = headlightConfig.distance;
            spot.angle = headlightConfig.angle;
            spot.penumbra = headlightConfig.penumbra;
            spot.decay = headlightConfig.decay;
            spot.castShadow = headlightConfig.castShadow;
            spot.position.copy(pos);

            const target = new THREE.Object3D();
            target.position.copy(pos).add(HEADLIGHT_TARGET_OFFSET);
            target.position.y = 0.5;
            this.lightsGroup.add(target);
            spot.target = target;
            this.headlightTargets.push(target);

            this.lightsGroup.add(spot);
            this.headlights.push(spot);
        });

        // Taillight glow point lights
        const taillightConfig = {
            color: 0xff0000,
            intensity: 20,
            distance: 8,
            decay: 1.5,
        };

        [TAILLIGHT_LEFT, TAILLIGHT_RIGHT].forEach((pos) => {
            const point = new THREE.PointLight(taillightConfig.color, taillightConfig.intensity);
            point.distance = taillightConfig.distance;
            point.decay = taillightConfig.decay;
            point.position.copy(pos);
            this.lightsGroup.add(point);
            this.taillights.push(point);
        });

        this.mesh.add(this.lightsGroup);
        this.setLightsOn(this.lightsOn);
    }

    setLightsOn(on) {
        this.lightsOn = on;
        if (!this.lightsGroup) return;
        this.headlights.forEach((light) => {
            light.visible = on;
        });
        this.taillights.forEach((light) => {
            light.visible = on;
        });
        this.lightsGroup.children.forEach((child) => {
            if (child.isMesh) {
                child.visible = on;
            }
        });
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

        // Ensure spotlight targets stay in sync (their matrices drive the beams).
        this.headlightTargets.forEach((target) => {
            target.updateMatrixWorld();
        });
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

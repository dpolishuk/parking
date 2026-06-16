import * as THREE from 'three';
import * as CANNON from 'cannon-es';
import {
    createBoxBody,
    createCylinderBody,
    createKinematicCarBody,
} from '../physics/Obstacles.js';

const ROAD_COLOR = 0x2a2a2a;
const LINE_COLOR = 0xffffff;
const CURB_COLOR = 0x9ca3af;
const POLE_COLOR = 0xfacc15;
const PARKED_CAR_COLOR = 0x64748b;
const TARGET_ZONE_COLOR = 0x22c55e;

export class ParkingScene {
    constructor(threeScene, world) {
        this.threeScene = threeScene;
        this.world = world;
        this.meshes = [];
        this.bodies = [];
        this.targetZone = null;
        this.currentMode = null;
    }

    build(mode) {
        if (mode !== 'parallel' && mode !== 'perpendicular') {
            throw new Error(`Unknown parking mode: ${mode}`);
        }

        this.clear();
        this.currentMode = mode;

        if (mode === 'parallel') {
            this.buildParallel();
        } else {
            this.buildPerpendicular();
        }
    }

    clear() {
        // Remove tracked meshes from the Three.js scene
        for (const mesh of this.meshes) {
            if (mesh.parent) {
                mesh.parent.remove(mesh);
            }
            if (mesh.geometry) {
                mesh.geometry.dispose();
            }
            if (mesh.material && !mesh.userData.sharedMaterial) {
                mesh.material.dispose();
            }
        }
        this.meshes = [];

        // Remove tracked physics bodies from the Cannon-es world
        for (const body of this.bodies) {
            this.world.removeBody(body);
        }
        this.bodies = [];

        this.targetZone = null;
    }

    _addMesh(mesh, options = {}) {
        mesh.userData.isParkingElement = true;
        if (options.isObstacle) {
            mesh.userData.isObstacle = true;
        }
        if (options.sharedMaterial) {
            mesh.userData.sharedMaterial = true;
        }
        this.meshes.push(mesh);
        this.threeScene.add(mesh);
        return mesh;
    }

    _addBody(body) {
        this.bodies.push(body);
        return body;
    }

    _createGroundPlane(width, depth, position, color = ROAD_COLOR) {
        const geometry = new THREE.PlaneGeometry(width, depth);
        const material = new THREE.MeshStandardMaterial({
            color,
            roughness: 0.9,
            metalness: 0.1,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.position.set(position.x, position.y, position.z);
        mesh.receiveShadow = true;
        this._addMesh(mesh);
        return mesh;
    }

    _createLine(width, depth, position, rotationY = 0) {
        const geometry = new THREE.PlaneGeometry(width, depth);
        const material = new THREE.MeshBasicMaterial({
            color: LINE_COLOR,
            transparent: true,
            opacity: 0.9,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = rotationY;
        mesh.position.set(position.x, position.y, position.z);
        this._addMesh(mesh);
        return mesh;
    }

    _createTargetZone(width, depth, position, rotationY = 0) {
        const geometry = new THREE.PlaneGeometry(width, depth);
        const material = new THREE.MeshBasicMaterial({
            color: TARGET_ZONE_COLOR,
            transparent: true,
            opacity: 0.35,
            side: THREE.DoubleSide,
            depthWrite: false,
        });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.rotation.x = -Math.PI / 2;
        mesh.rotation.z = rotationY;
        mesh.position.set(position.x, position.y, position.z);
        mesh.userData.isTargetZone = true;
        this._addMesh(mesh);
        this.targetZone = mesh;
        return mesh;
    }

    _createCurb(size, position) {
        const geometry = new THREE.BoxGeometry(size.x, size.y, size.z);
        const material = new THREE.MeshStandardMaterial({ color: CURB_COLOR });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position.x, position.y, position.z);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this._addMesh(mesh, { isObstacle: true });

        const body = createBoxBody(
            this.world,
            position,
            { x: size.x / 2, y: size.y / 2, z: size.z / 2 }
        );
        this._addBody(body);
        return { mesh, body };
    }

    _createPole(radius, height, position) {
        const geometry = new THREE.CylinderGeometry(radius, radius, height, 16);
        const material = new THREE.MeshStandardMaterial({ color: POLE_COLOR });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position.x, position.y, position.z);
        mesh.castShadow = true;
        this._addMesh(mesh, { isObstacle: true });

        const body = createCylinderBody(this.world, position, radius, height);
        this._addBody(body);
        return { mesh, body };
    }

    _createParkedCar(position, quaternion, dimensions) {
        const geometry = new THREE.BoxGeometry(dimensions.x, dimensions.y, dimensions.z);
        const material = new THREE.MeshStandardMaterial({ color: PARKED_CAR_COLOR });
        const mesh = new THREE.Mesh(geometry, material);
        mesh.position.set(position.x, position.y + dimensions.y / 2, position.z);
        mesh.quaternion.copy(quaternion);
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        this._addMesh(mesh, { isObstacle: true });

        const body = createKinematicCarBody(
            this.world,
            { x: position.x, y: position.y + dimensions.y / 2, z: position.z },
            quaternion
        );
        this._addBody(body);
        return { mesh, body };
    }

    buildParallel() {
        // Road plane
        this._createGroundPlane(40, 12, { x: 0, y: 0.005, z: 0 });

        // Parking spots and lines
        const spotCount = 5;
        const spotSpacing = 6.0;
        const spotLength = 5.5;
        const spotWidth = 2.5;
        const spotZ = -4.5;

        for (let i = -2; i <= 2; i++) {
            const x = i * spotSpacing;
            // Left and right boundary lines for each spot
            this._createLine(spotLength, 0.1, { x, y: 0.02, z: spotZ - spotWidth / 2 });
            this._createLine(spotLength, 0.1, { x, y: 0.02, z: spotZ + spotWidth / 2 });
        }

        // Curb behind the parking spots
        this._createCurb(
            { x: 31, y: 0.15, z: 0.3 },
            { x: 0, y: 0.075, z: -6.5 }
        );

        // Yellow poles
        this._createPole(0.08, 1.5, { x: -2.9, y: 0.75, z: -6.5 });
        this._createPole(0.08, 1.5, { x: 2.9, y: 0.75, z: -6.5 });

        // Parked cars (facing +X)
        const carQuaternion = new CANNON.Quaternion(0, 0, 0, 1);
        this._createParkedCar(
            { x: -6.0, y: 0, z: -4.5 },
            carQuaternion,
            { x: 4.4, y: 1.5, z: 1.8 }
        );
        this._createParkedCar(
            { x: 6.0, y: 0, z: -4.5 },
            carQuaternion,
            { x: 4.4, y: 1.5, z: 1.8 }
        );

        // Target zone (middle spot)
        this._createTargetZone(5.3, 2.3, { x: 0, y: 0.03, z: -4.5 });
    }

    buildPerpendicular() {
        // Main lane
        this._createGroundPlane(30, 6, { x: 0, y: 0.005, z: 7 });

        // Parking spots and lines
        const spotCount = 5;
        const spotSpacing = 3.0;
        const spotWidth = 2.5;
        const spotDepth = 5.0;
        const spotZ = 3.5;

        for (let i = -2; i <= 2; i++) {
            const x = i * spotSpacing;
            // Left and right boundary lines for each spot (along Z)
            this._createLine(0.1, spotDepth, { x: x - spotWidth / 2, y: 0.02, z: spotZ });
            this._createLine(0.1, spotDepth, { x: x + spotWidth / 2, y: 0.02, z: spotZ });
        }

        // Back wall
        this._createCurb(
            { x: 13, y: 0.2, z: 0.3 },
            { x: 0, y: 0.1, z: 6.2 }
        );

        // Yellow poles
        this._createPole(0.08, 1.5, { x: -1.2, y: 0.75, z: 6.0 });
        this._createPole(0.08, 1.5, { x: 1.2, y: 0.75, z: 6.0 });

        // Parked cars (facing +Z)
        const carQuaternion = new CANNON.Quaternion();
        carQuaternion.setFromEuler(0, Math.PI / 2, 0);
        this._createParkedCar(
            { x: -3.0, y: 0, z: 3.5 },
            carQuaternion,
            { x: 1.8, y: 1.5, z: 4.4 }
        );
        this._createParkedCar(
            { x: 3.0, y: 0, z: 3.5 },
            carQuaternion,
            { x: 1.8, y: 1.5, z: 4.4 }
        );

        // Target zone (middle spot)
        this._createTargetZone(2.3, 4.8, { x: 0, y: 0.03, z: 3.5 });
    }
}

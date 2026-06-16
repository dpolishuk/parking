import * as THREE from 'three';
import fs from 'fs';
import path from 'path';

// Polyfill FileReader for GLTFExporter in Node.js.
if (typeof globalThis.FileReader === 'undefined') {
    globalThis.FileReader = class FileReader {
        readAsArrayBuffer(blob) {
            blob.arrayBuffer().then((arrayBuffer) => {
                this.result = arrayBuffer;
                if (typeof this.onloadend === 'function') {
                    this.onloadend();
                }
            });
        }
    };
}

import { GLTFExporter } from 'three/examples/jsm/exporters/GLTFExporter.js';

const CHASSIS_LENGTH = 4.4;
const CHASSIS_WIDTH = 1.8;
const CHASSIS_HEIGHT = 1.0;
const WHEEL_RADIUS = 0.35;
const WHEEL_WIDTH = 0.25;
const WHEEL_BASE = 2.8;
const TRACK_WIDTH = CHASSIS_WIDTH - 0.2;

const car = new THREE.Group();
car.name = 'CarRoot';

// Chassis body
const chassisGeo = new THREE.BoxGeometry(CHASSIS_LENGTH, CHASSIS_HEIGHT, CHASSIS_WIDTH);
const chassisMat = new THREE.MeshStandardMaterial({
    color: 0x3b82f6,
    metalness: 0.5,
    roughness: 0.3,
});
const chassis = new THREE.Mesh(chassisGeo, chassisMat);
chassis.name = 'Chassis';
chassis.position.set(0, 0.75, 0);
chassis.castShadow = true;
chassis.receiveShadow = true;
car.add(chassis);

// Cabin
const cabinGeo = new THREE.BoxGeometry(2.2, 0.6, 1.4);
const cabinMat = new THREE.MeshStandardMaterial({
    color: 0x1e293b,
    roughness: 0.2,
    metalness: 0.1,
});
const cabin = new THREE.Mesh(cabinGeo, cabinMat);
cabin.name = 'Cabin';
cabin.position.set(-0.2, 1.5, 0);
cabin.castShadow = true;
car.add(cabin);

// Wheels are cylinders with their local Y as the cylinder axis.
// The physics wheels roll around the car's Z (width) axis, so CarModel.js
// will apply a local quaternion offset of rotateX(-PI/2) to align the
// mesh Y-axis with the physics Z-axis.
const wheelGeo = new THREE.CylinderGeometry(WHEEL_RADIUS, WHEEL_RADIUS, WHEEL_WIDTH, 32);
const wheelMat = new THREE.MeshStandardMaterial({
    color: 0x111111,
    roughness: 0.8,
    metalness: 0.1,
});

const wheelPositions = [
    { name: 'WheelFL', x: WHEEL_BASE / 2, z: TRACK_WIDTH / 2 },
    { name: 'WheelFR', x: WHEEL_BASE / 2, z: -TRACK_WIDTH / 2 },
    { name: 'WheelRL', x: -WHEEL_BASE / 2, z: TRACK_WIDTH / 2 },
    { name: 'WheelRR', x: -WHEEL_BASE / 2, z: -TRACK_WIDTH / 2 },
];

for (const pos of wheelPositions) {
    const wheel = new THREE.Mesh(wheelGeo, wheelMat);
    wheel.name = pos.name;
    wheel.position.set(pos.x, 0.8, pos.z);
    wheel.castShadow = true;
    wheel.receiveShadow = true;
    car.add(wheel);
}

const exporter = new GLTFExporter();
exporter.parse(
    car,
    (gltf) => {
        const outputPath = path.resolve('../../assets/models/car_sedan.glb');
        // With binary: true gltf is an ArrayBuffer.
        const buffer = Buffer.from(gltf);
        fs.writeFileSync(outputPath, buffer);
        console.log(`Wrote ${outputPath} (${buffer.length} bytes)`);
    },
    (err) => {
        console.error('GLTF export failed:', err);
        process.exit(1);
    },
    { binary: true }
);

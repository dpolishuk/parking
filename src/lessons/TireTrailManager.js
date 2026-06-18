import * as THREE from 'three';
import { WHEEL_RADIUS } from '../physics/Vehicle.js';

const WHEEL_KEYS = ['fl', 'fr', 'rl', 'rr'];

const AXLE_COLORS = {
    front: 0xf97316,
    rear: 0x22d3ee,
};

const WHEEL_AXLE = {
    fl: 'front',
    fr: 'front',
    rl: 'rear',
    rr: 'rear',
};

/**
 * Manages persistent tire-trail lines for the 3D practice scene.
 *
 * Samples ground-contact points from physics wheel world positions and renders
 * them as simple Three.js Line objects. Uses a fixed-size circular buffer per
 * wheel to avoid unbounded memory growth.
 */
export class TireTrailManager {
    /**
     * @param {Scene} scene
     * @param {number} [maxTrailLength=400]
     */
    constructor(scene, maxTrailLength = 400) {
        this.scene = scene;
        this.maxTrailLength = maxTrailLength;

        this.buffers = {
            fl: [],
            fr: [],
            rl: [],
            rr: [],
        };

        this.lines = {};
        this.materials = {};

        for (const key of WHEEL_KEYS) {
            const geometry = new THREE.BufferGeometry();
            const material = new THREE.LineBasicMaterial({
                color: AXLE_COLORS[WHEEL_AXLE[key]],
            });
            const line = new THREE.Line(geometry, material);
            line.frustumCulled = false;
            this.scene.add(line);
            this.lines[key] = line;
            this.materials[key] = material;
        }
    }

    /**
     * Append current ground-contact points for each wheel.
     *
     * @param {{fl:{x,y,z}, fr:{x,y,z}, rl:{x,y,z}, rr:{x,y,z}}} wheelWorldPositions
     */
    sample(wheelWorldPositions) {
        for (const key of WHEEL_KEYS) {
            const pos = wheelWorldPositions[key];
            if (!pos || typeof pos.x !== 'number' || typeof pos.y !== 'number' || typeof pos.z !== 'number') {
                continue;
            }

            const contactY = Math.max(0, pos.y - WHEEL_RADIUS);
            const buffer = this.buffers[key];
            buffer.push({ x: pos.x, y: contactY, z: pos.z });

            if (buffer.length > this.maxTrailLength) {
                buffer.shift();
            }
        }
    }

    /** Write buffered points into the four line geometries. */
    updateGeometry() {
        for (const key of WHEEL_KEYS) {
            const buffer = this.buffers[key];
            const geometry = this.lines[key].geometry;
            const positions = new Float32Array(buffer.length * 3);

            for (let i = 0; i < buffer.length; i++) {
                const point = buffer[i];
                positions[i * 3] = point.x;
                positions[i * 3 + 1] = point.y;
                positions[i * 3 + 2] = point.z;
            }

            geometry.setAttribute('position', new THREE.BufferAttribute(positions, 3));
            geometry.attributes.position.needsUpdate = true;
            geometry.setDrawRange(0, buffer.length);
        }
    }

    /** Reset all buffers and update geometry to empty lines. */
    clear() {
        for (const key of WHEEL_KEYS) {
            this.buffers[key].length = 0;
        }
        this.updateGeometry();
    }

    /**
     * @returns {{fl:number, fr:number, rl:number, rr:number}}
     */
    getPointCounts() {
        return {
            fl: this.buffers.fl.length,
            fr: this.buffers.fr.length,
            rl: this.buffers.rl.length,
            rr: this.buffers.rr.length,
        };
    }

    /** Dispose all geometries, materials, and remove lines from the scene. */
    dispose() {
        for (const key of WHEEL_KEYS) {
            const line = this.lines[key];
            if (line) {
                this.scene.remove(line);
                line.geometry.dispose();
                this.materials[key].dispose();
            }
        }
        this.lines = {};
        this.materials = {};
    }
}

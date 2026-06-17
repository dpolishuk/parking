import * as CANNON from 'cannon-es';

export const GRAVITY = -9.82;
export const FIXED_DT = 1 / 60;

export class World {
    constructor() {
        this.world = new CANNON.World({
            gravity: new CANNON.Vec3(0, GRAVITY, 0),
        });

        // Broadphase
        this.world.broadphase = new CANNON.SAPBroadphase(this.world);
        this.world.allowSleep = true;

        // Default materials
        this.defaultMaterial = new CANNON.Material('default');
        this.defaultContactMaterial = new CANNON.ContactMaterial(
            this.defaultMaterial,
            this.defaultMaterial,
            {
                friction: 0.9,
                restitution: 0.0,
            }
        );
        this.world.addContactMaterial(this.defaultContactMaterial);
        this.world.defaultContactMaterial = this.defaultContactMaterial;

        this.createGround();
    }

    createGround() {
        const groundBody = new CANNON.Body({
            type: CANNON.Body.STATIC,
            mass: 0,
            material: this.defaultMaterial,
        });
        // Cannon Plane faces +Z by default; rotate so +Y is up
        groundBody.addShape(new CANNON.Plane());
        groundBody.quaternion.setFromEuler(-Math.PI / 2, 0, 0);
        this.world.addBody(groundBody);
        this.groundBody = groundBody;
    }

    addBody(body) {
        this.world.addBody(body);
    }

    removeBody(body) {
        this.world.removeBody(body);
    }

    step(dt = FIXED_DT) {
        this.world.step(dt);
    }

    getWorld() {
        return this.world;
    }

    /** Remove every body from the physics world so it can be garbage collected. */
    clear() {
        const bodies = this.world.bodies.slice();
        for (const body of bodies) {
            this.world.removeBody(body);
        }
        this.groundBody = null;
    }
}

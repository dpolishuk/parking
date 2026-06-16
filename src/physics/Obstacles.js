import * as CANNON from 'cannon-es';
import { CHASSIS_LENGTH, CHASSIS_HEIGHT, CHASSIS_WIDTH } from './Vehicle.js';

/**
 * Create a static or kinematic box physics body.
 * @param {import('./World.js').World} world
 * @param {{x:number, y:number, z:number}} position
 * @param {{x:number, y:number, z:number}} halfExtents
 * @param {{mass?: number, isKinematic?: boolean, quaternion?: CANNON.Quaternion}} [options]
 * @returns {CANNON.Body}
 */
export function createBoxBody(world, position, halfExtents, options = {}) {
    const isKinematic = options.isKinematic || false;
    const mass = isKinematic ? 0 : (options.mass ?? 0);

    const body = new CANNON.Body({
        mass,
        type: isKinematic ? CANNON.Body.KINEMATIC : CANNON.Body.STATIC,
        material: world.defaultMaterial,
        position: new CANNON.Vec3(position.x, position.y, position.z),
    });

    if (options.quaternion) {
        body.quaternion.copy(options.quaternion);
    }

    body.addShape(new CANNON.Box(new CANNON.Vec3(halfExtents.x, halfExtents.y, halfExtents.z)));
    world.addBody(body);
    return body;
}

/**
 * Create a static cylinder physics body aligned along the Y-axis.
 * @param {import('./World.js').World} world
 * @param {{x:number, y:number, z:number}} position
 * @param {number} radius
 * @param {number} height
 * @param {{quaternion?: CANNON.Quaternion}} [options]
 * @returns {CANNON.Body}
 */
export function createCylinderBody(world, position, radius, height, options = {}) {
    const body = new CANNON.Body({
        mass: 0,
        type: CANNON.Body.STATIC,
        material: world.defaultMaterial,
        position: new CANNON.Vec3(position.x, position.y, position.z),
    });

    if (options.quaternion) {
        body.quaternion.copy(options.quaternion);
    }

    // Cannon-es Cylinder is aligned along the Z-axis by default; rotate to stand upright (Y-axis)
    const shapeQuaternion = new CANNON.Quaternion();
    shapeQuaternion.setFromEuler(-Math.PI / 2, 0, 0);
    body.addShape(
        new CANNON.Cylinder(radius, radius, height, 16),
        new CANNON.Vec3(0, 0, 0),
        shapeQuaternion
    );

    world.addBody(body);
    return body;
}

/**
 * Create a kinematic box body matching the player chassis dimensions.
 * @param {import('./World.js').World} world
 * @param {{x:number, y:number, z:number}} position
 * @param {CANNON.Quaternion} quaternion
 * @returns {CANNON.Body}
 */
export function createKinematicCarBody(world, position, quaternion) {
    return createBoxBody(
        world,
        position,
        {
            x: CHASSIS_LENGTH / 2,
            y: CHASSIS_HEIGHT / 2,
            z: CHASSIS_WIDTH / 2,
        },
        {
            isKinematic: true,
            quaternion,
        }
    );
}

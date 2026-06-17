/**
 * Ackermann steering geometry for SVG wheel track diagrams.
 *
 * The world convention follows kinematicPath.js: +x is right/east, +z is
 * down/south, and positive yaw rotates the car clockwise when looking down
 * at the (x, z) plane.
 *
 * At yaw = 0 the car points along +z, with the left side at -x and the right
 * side at +x. This matches the SVG cartoon car which points toward negative
 * SVG Y (i.e. world +z).
 */

export const WHEELBASE = 2.8;
export const TRACK_WIDTH = 1.6;

const HALF_WHEELBASE = WHEELBASE / 2;
const HALF_TRACK = TRACK_WIDTH / 2;

const LOCAL_WHEEL_OFFSETS = {
    fl: { x: -HALF_TRACK, z: HALF_WHEELBASE },
    fr: { x: HALF_TRACK, z: HALF_WHEELBASE },
    rl: { x: -HALF_TRACK, z: -HALF_WHEELBASE },
    rr: { x: HALF_TRACK, z: -HALF_WHEELBASE },
};

/**
 * Rotate a 2D vector by yaw.
 * Positive yaw rotates clockwise in the (x, z) plane.
 */
function rotateOffset(offset, yaw) {
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);
    return {
        x: offset.x * cos - offset.z * sin,
        z: offset.x * sin + offset.z * cos,
    };
}

/**
 * Compute world coordinates for the four wheels of a car pose.
 *
 * @param {{ x: number, z: number, yaw: number }} pose
 * @param {number} [wheelbase=WHEELBASE]
 * @param {number} [trackWidth=TRACK_WIDTH]
 * @returns {{ fl: {x,z}, fr: {x,z}, rl: {x,z}, rr: {x,z} }}
 */
export function computeWheelPositions(pose, wheelbase = WHEELBASE, trackWidth = TRACK_WIDTH) {
    const halfL = wheelbase / 2;
    const halfW = trackWidth / 2;

    const offsets = {
        fl: { x: -halfW, z: halfL },
        fr: { x: halfW, z: halfL },
        rl: { x: -halfW, z: -halfL },
        rr: { x: halfW, z: -halfL },
    };

    const result = {};
    for (const key of ['fl', 'fr', 'rl', 'rr']) {
        const rotated = rotateOffset(offsets[key], pose.yaw);
        result[key] = {
            x: pose.x + rotated.x,
            z: pose.z + rotated.z,
        };
    }
    return result;
}

/**
 * Compute Ackermann steering angles for the front wheels given a path curvature.
 *
 * @param {number} curvature - Signed curvature (1 / turning radius). Positive
 *   values produce a left turn, negative values a right turn.
 * @param {number} [wheelbase=WHEELBASE]
 * @param {number} [trackWidth=TRACK_WIDTH]
 * @returns {{ fl: number, fr: number }} Steering angles in radians.
 */
export function computeAckermannSteering(curvature, wheelbase = WHEELBASE, trackWidth = TRACK_WIDTH) {
    if (curvature === 0) {
        return { fl: 0, fr: 0 };
    }

    const R = 1 / curvature;
    const halfW = trackWidth / 2;

    // Each front wheel aims at the common turning center located a signed
    // distance R to the left of the rear axle center.
    const left = Math.atan(wheelbase / (R - halfW));
    const right = Math.atan(wheelbase / (R + halfW));

    return { fl: left, fr: right };
}

/**
 * Compute wheel-track point sequences along a path of poses.
 *
 * @param {Array<{ x: number, z: number, yaw: number }>} poses
 * @param {number} [wheelbase=WHEELBASE]
 * @param {number} [trackWidth=TRACK_WIDTH]
 * @returns {{ fl: Array<{x,z}>, fr: Array<{x,z}>, rl: Array<{x,z}>, rr: Array<{x,z}> }}
 */
export function computeWheelTracks(poses, wheelbase = WHEELBASE, trackWidth = TRACK_WIDTH) {
    const tracks = {
        fl: [],
        fr: [],
        rl: [],
        rr: [],
    };

    for (const pose of poses) {
        const positions = computeWheelPositions(pose, wheelbase, trackWidth);
        for (const key of ['fl', 'fr', 'rl', 'rr']) {
            tracks[key].push(positions[key]);
        }
    }

    return tracks;
}

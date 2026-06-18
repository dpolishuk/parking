/**
 * Kinematic path interpolation for the cartoon parking diagrams.
 *
 * A real car cannot slide sideways — it can only move in the direction its
 * wheels point (forward) or the opposite direction (reverse). This module
 * builds a smooth path between two car poses that respects that constraint:
 *
 *   * The position curve follows a cubic Hermite spline whose tangents are the
 *     car's motion direction, not necessarily the car's heading (reverse
 *     segments use heading + π).
 *   * The car's orientation is interpolated directly between the start and end
 *     headings, taking the shortest rotation direction, so the car never
 *     overspins.
 *
 * The result is a physically plausible arc that looks like a car actually
 * driving, rather than a shape sliding in a straight line.
 */

function hermiteBasis00(t) {
    return 2 * t * t * t - 3 * t * t + 1;
}

function hermiteBasis10(t) {
    return t * t * t - 2 * t * t + t;
}

function hermiteBasis01(t) {
    return -2 * t * t * t + 3 * t * t;
}

function hermiteBasis11(t) {
    return t * t * t - t * t;
}

/**
 * Wrap a yaw angle to the range [-π, π].
 *
 * @param {number} yaw - Angle in radians.
 * @returns {number} Equivalent angle in [-π, π].
 */
export function normalizeYaw(yaw) {
    while (yaw > Math.PI) yaw -= 2 * Math.PI;
    while (yaw < -Math.PI) yaw += 2 * Math.PI;
    return yaw;
}

/**
 * Compute the shortest signed rotation from `current` to `target`.
 *
 * @param {number} target - Target yaw in radians.
 * @param {number} current - Current yaw in radians.
 * @returns {number} Signed difference in [-π, π].
 */
export function yawDifference(target, current) {
    let diff = target - current;
    return normalizeYaw(diff);
}

/**
 * Decide whether a segment should be driven in reverse.
 *
 * We compare the chord direction against the car heading (forward) and the
 * opposite heading (reverse). The option whose tangents are closer to the
 * chord on both ends is chosen.
 *
 * @param {{ x: number, z: number, yaw: number }} startPose
 * @param {{ x: number, z: number, yaw: number }} targetPose
 * @returns {boolean}
 */
export function isReverseSegment(startPose, targetPose) {
    const dx = targetPose.x - startPose.x;
    const dz = targetPose.z - startPose.z;
    const chord = Math.atan2(dz, dx);

    const forwardError = Math.abs(yawDifference(startPose.yaw, chord))
        + Math.abs(yawDifference(targetPose.yaw, chord));
    const reverseError = Math.abs(yawDifference(startPose.yaw + Math.PI, chord))
        + Math.abs(yawDifference(targetPose.yaw + Math.PI, chord));

    return reverseError < forwardError;
}

/**
 * Compute a smooth path between two car poses.
 *
 * @param {{ x: number, z: number, yaw: number }} startPose
 * @param {{ x: number, z: number, yaw: number }} targetPose
 * @param {number} [steps=30] - Number of interpolated points (excluding start).
 * @returns {Array<{ x: number, z: number, yaw: number }>} Poses from start to target.
 */
export function computeKinematicPath(startPose, targetPose, steps = 30) {
    const dx = targetPose.x - startPose.x;
    const dz = targetPose.z - startPose.z;
    const chord = Math.sqrt(dx * dx + dz * dz);

    const reverse = isReverseSegment(startPose, targetPose);

    // Tangent scale: a value between 0.4 and 0.6 of the chord gives a smooth
    // arc without overshooting for typical parking turns.
    const tangentScale = chord * 0.5;

    const startMotionYaw = reverse ? startPose.yaw + Math.PI : startPose.yaw;
    const targetMotionYaw = reverse ? targetPose.yaw + Math.PI : targetPose.yaw;

    const startTanX = Math.cos(startMotionYaw) * tangentScale;
    const startTanZ = Math.sin(startMotionYaw) * tangentScale;
    const targetTanX = Math.cos(targetMotionYaw) * tangentScale;
    const targetTanZ = Math.sin(targetMotionYaw) * tangentScale;

    // Shortest-path rotation for the car's orientation.
    let deltaYaw = yawDifference(targetPose.yaw, startPose.yaw);

    const path = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;

        const h00 = hermiteBasis00(t);
        const h10 = hermiteBasis10(t);
        const h01 = hermiteBasis01(t);
        const h11 = hermiteBasis11(t);

        const x = h00 * startPose.x + h10 * startTanX + h01 * targetPose.x + h11 * targetTanX;
        const z = h00 * startPose.z + h10 * startTanZ + h01 * targetPose.z + h11 * targetTanZ;
        const yaw = normalizeYaw(startPose.yaw + deltaYaw * t);

        path.push({ x, z, yaw });
    }

    return path;
}

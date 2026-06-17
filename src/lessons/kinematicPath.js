/**
 * Kinematic path interpolation for the cartoon parking diagrams.
 *
 * Instead of linearly interpolating position and yaw, we use a cubic Hermite
 * spline that respects the start and end headings. This produces a smooth,
 * physically plausible turning arc (similar to what a real car with Ackermann
 * steering would follow at low speed) and avoids the "sliding" look of straight
 * line interpolation.
 *
 * The tangent vectors are derived from the start/end yaw and scaled by the
 * chord length so the curve is neither too tight nor too loose.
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

function normalizeYaw(yaw) {
    while (yaw > Math.PI) yaw -= 2 * Math.PI;
    while (yaw < -Math.PI) yaw += 2 * Math.PI;
    return yaw;
}

function yawDifference(target, current) {
    let diff = target - current;
    return normalizeYaw(diff);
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

    const startYaw = normalizeYaw(startPose.yaw);
    const targetYaw = normalizeYaw(targetPose.yaw);
    const deltaYaw = yawDifference(targetYaw, startYaw);

    // Tangent scale: make the curve bend enough to align with headings without
    // overshooting. A value between 0.3 and 0.6 of the chord works well for
    // typical parking arcs.
    const tangentScale = chord * 0.5;

    const startTanX = Math.cos(startYaw) * tangentScale;
    const startTanZ = Math.sin(startYaw) * tangentScale;
    const targetTanX = Math.cos(targetYaw) * tangentScale;
    const targetTanZ = Math.sin(targetYaw) * tangentScale;

    const path = [];
    for (let i = 0; i <= steps; i++) {
        const t = i / steps;

        const h00 = hermiteBasis00(t);
        const h10 = hermiteBasis10(t);
        const h01 = hermiteBasis01(t);
        const h11 = hermiteBasis11(t);

        const x = h00 * startPose.x + h10 * startTanX + h01 * targetPose.x + h11 * targetTanX;
        const z = h00 * startPose.z + h10 * startTanZ + h01 * targetPose.z + h11 * targetTanZ;

        // Derivative of the Hermite spline gives the tangent direction.
        const dxdt = (6 * t * t - 6 * t) * startPose.x
            + (3 * t * t - 4 * t + 1) * startTanX
            + (-6 * t * t + 6 * t) * targetPose.x
            + (3 * t * t - 2 * t) * targetTanX;
        const dzdt = (6 * t * t - 6 * t) * startPose.z
            + (3 * t * t - 4 * t + 1) * startTanZ
            + (-6 * t * t + 6 * t) * targetPose.z
            + (3 * t * t - 2 * t) * targetTanZ;

        const yaw = Math.atan2(dzdt, dxdt);

        path.push({ x, z, yaw });
    }

    return path;
}

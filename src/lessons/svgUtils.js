/**
 * Convert a 3D car pose to an SVG transform string.
 * The SVG viewBox uses Y-down for the diagram, so Z is inverted.
 * @param {{ x: number, z: number, yaw: number }} pose
 * @returns {string}
 */
export function poseToSvgTransform(pose) {
    const x = pose.x;
    const y = -pose.z;
    const angle = -(pose.yaw * 180) / Math.PI;
    return `translate(${x.toFixed(3)}, ${y.toFixed(3)}) rotate(${angle.toFixed(3)})`;
}

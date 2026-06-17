/**
 * Lesson data for the cartoon parking lesson viewer.
 *
 * Each lesson contains a title and an ordered list of phases. A phase must
 * have a unique id, a human-readable caption, and a carPose with x, z, yaw.
 *
 * Poses are chosen so that each phase transition is kinematically plausible:
 * the car either drives forward along its heading or reverses along the
 * opposite heading. This lets the animation follow a realistic arc instead
 * of sliding sideways or spinning unnaturally.
 */
export const LESSONS = {
    parallel: {
        title: 'Parallel Parking',
        phases: [
            {
                id: 'align',
                caption: 'Align with the car ahead',
                carPose: { x: 0, z: 0, yaw: 0 },
            },
            {
                id: 'reverse-turn',
                caption: 'Reverse and turn toward the curb',
                carPose: { x: -2, z: 3, yaw: -0.6 },
            },
            {
                id: 'straighten',
                caption: 'Straighten into the spot',
                carPose: { x: -4, z: 6, yaw: 0 },
            },
        ],
    },
    perpendicular: {
        title: 'Perpendicular Parking',
        phases: [
            {
                id: 'position',
                caption: 'Position beside the spot',
                carPose: { x: 3, z: 10, yaw: -Math.PI / 2 },
            },
            {
                id: 'turn-in',
                caption: 'Turn into the space',
                carPose: { x: -2, z: 6, yaw: Math.PI },
            },
            {
                id: 'center',
                caption: 'Center in the spot',
                carPose: { x: -4, z: 3.5, yaw: Math.PI },
            },
        ],
    },
    angle: {
        title: 'Angle Parking',
        phases: [
            {
                id: 'approach',
                caption: 'Approach at an angle',
                carPose: { x: 2, z: 2, yaw: 3 * Math.PI / 4 },
            },
            {
                id: 'roll-in',
                caption: 'Roll into the angled space',
                carPose: { x: -1, z: 5, yaw: 3 * Math.PI / 4 },
            },
            {
                id: 'settle',
                caption: 'Settle in the spot',
                carPose: { x: -2, z: 7, yaw: 3 * Math.PI / 4 },
            },
        ],
    },
};

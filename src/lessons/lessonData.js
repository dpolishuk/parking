export const LESSONS = {
    parallel: {
        title: 'Parallel Parking',
        phases: [
            {
                id: 'align',
                caption: 'Align with the car ahead',
                carPose: { x: 0, z: 6, yaw: 0 },
                steer: 0,
            },
            {
                id: 'reverse-turn',
                caption: 'Reverse and turn toward the curb',
                carPose: { x: -2, z: 3, yaw: -0.5 },
                steer: 1,
            },
            {
                id: 'straighten',
                caption: 'Straighten into the spot',
                carPose: { x: -4, z: -4.5, yaw: 0 },
                steer: 0,
            },
        ],
    },
    perpendicular: {
        title: 'Perpendicular Parking',
        phases: [
            {
                id: 'position',
                caption: 'Position beside the spot',
                carPose: { x: 0, z: 10, yaw: 0 },
                steer: 0,
            },
            {
                id: 'turn-in',
                caption: 'Turn into the space',
                carPose: { x: -3, z: 6, yaw: -Math.PI / 2 },
                steer: 1,
            },
            {
                id: 'center',
                caption: 'Center in the spot',
                carPose: { x: -4, z: 3.5, yaw: -Math.PI / 2 },
                steer: 0,
            },
        ],
    },
    angle: {
        title: 'Angle Parking',
        phases: [
            {
                id: 'approach',
                caption: 'Approach at an angle',
                carPose: { x: 0, z: 8, yaw: Math.PI / 6 },
                steer: 0,
            },
            {
                id: 'roll-in',
                caption: 'Roll into the angled space',
                carPose: { x: -2, z: 5, yaw: Math.PI / 6 },
                steer: 0.3,
            },
            {
                id: 'settle',
                caption: 'Settle in the spot',
                carPose: { x: -3, z: 3.5, yaw: Math.PI / 6 },
                steer: 0,
            },
        ],
    },
};

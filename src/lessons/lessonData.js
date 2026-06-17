const START_Y = 1.0;
const VEHICLE_SIZE = { width: 1.9, length: 4.5 };

function simulatorPose(x, z, yaw) {
    return { x, y: START_Y, z, yaw };
}

function phase(id, caption, x, z, yaw) {
    return {
        id,
        caption,
        carPose: { x, z, yaw },
    };
}

function line(id, type, from, to) {
    return { id, type, from, to };
}

function vehicle(id, role, x, z, yaw) {
    return {
        id,
        type: 'vehicle',
        role,
        pose: { x, z, yaw },
        size: VEHICLE_SIZE,
    };
}

function cone(id, x, z) {
    return {
        id,
        type: 'cone',
        role: 'boundary-reference',
        pose: { x, z, yaw: 0 },
        size: { width: 0.35, length: 0.35 },
    };
}

function commonRubric(alignment) {
    return {
        finalPosition: {
            maxOffset: 0.45,
            seriousOffset: 0.9,
        },
        heading: {
            maxError: 0.15,
            seriousError: 0.35,
        },
        alignment,
        speedControl: {
            maxSpeed: 2.2,
            harshInputLimit: 3,
        },
        corrections: {
            minorFaultAfter: 1,
            seriousFaultAfter: 3,
        },
        violations: {
            collision: 'serious',
            curbContact: 'serious',
            boundaryCrossing: 'serious',
        },
        classification: {
            passMaxMinorFaults: 2,
            minorFaultMaxScore: 84,
            seriousFailureScore: 0,
            labels: {
                pass: 'Pass',
                minor: 'Minor faults',
                serious: 'Serious failure',
            },
        },
    };
}

/**
 * Parking tutor lesson definitions.
 *
 * `phases[].carPose` remains compatible with DiagramRenderer and
 * DiagramAnimator. The richer `scenario` and `scoringRubric` sections are the
 * source of truth for simulator overlays and the future scoring engine.
 */
export const LESSONS = {
    parallel: {
        id: 'parallel',
        title: 'Parallel Parking',
        summary: 'Reverse into a curbside space between two reference vehicles while finishing close and parallel to the curb.',
        maneuverType: 'parallel',
        studySteps: [
            {
                id: 'prepare',
                title: 'Prepare beside the front vehicle',
                detail: 'Stop roughly one metre out from the reference vehicle with rear bumpers aligned and wheels straight.',
            },
            {
                id: 'reverse-turn',
                title: 'Reverse with full steering lock',
                detail: 'Reverse slowly until the rear wheel reference point reaches the front vehicle bumper line.',
            },
            {
                id: 'counter-steer',
                title: 'Counter-steer into the bay',
                detail: 'Unwind and steer away from the curb so the front clears the reference vehicle.',
            },
            {
                id: 'straighten',
                title: 'Straighten and settle',
                detail: 'Finish parallel to the curb, centered in the gap, and within the target curb distance.',
            },
        ],
        referencePoints: [
            {
                id: 'rear-bumper-line',
                label: 'Rear bumper alignment',
                description: 'Start with your rear bumper level with the rear bumper of the front vehicle.',
                pose: { x: 0, z: 0, yaw: 0 },
            },
            {
                id: 'curb-gap',
                label: 'Curb distance',
                description: 'Final left-side gap should be about 0.3 m without mounting or touching the curb.',
                point: { x: -5.15, z: 6 },
            },
        ],
        observationPrompts: [
            {
                id: 'traffic-check',
                timing: 'before reversing',
                prompt: 'Check mirrors, blind spots, and traffic from behind before selecting reverse.',
            },
            {
                id: 'front-swing-check',
                timing: 'during counter-steer',
                prompt: 'Watch the front corner clearing the vehicle ahead.',
            },
        ],
        phases: [
            phase('align', 'Align with the car ahead', 0, 0, 0),
            phase('reverse-turn', 'Reverse and turn toward the curb', -2, 3, -0.6),
            phase('straighten', 'Straighten into the spot', -4, 6, 0),
        ],
        scenario: {
            startPose: simulatorPose(0, 0, 0),
            goalZone: {
                id: 'parallel-goal',
                type: 'oriented-box',
                center: { x: -4, z: 6, yaw: 0 },
                size: { width: 2.5, length: 6.2 },
                positionTolerance: { x: 0.35, z: 0.55 },
                headingTolerance: 0.12,
            },
            boundaries: [
                line('curb-line', 'line', { x: -5.2, z: -1 }, { x: -5.2, z: 13.8 }),
                line('traffic-lane-edge', 'line', { x: 1.5, z: -1 }, { x: 1.5, z: 13.8 }),
            ],
            obstacles: [
                vehicle('front-reference-car', 'reference-vehicle', -4, 11.4, 0),
                vehicle('rear-reference-car', 'reference-vehicle', -4, -1.8, 0),
            ],
            markers: [
                line('curb-marker', 'curb', { x: -5.2, z: -1 }, { x: -5.2, z: 13.8 }),
                { id: 'rear-bumper-marker', type: 'alignment-point', point: { x: -4, z: 1.5 } },
            ],
            allowedDirections: ['reverse', 'forward'],
            reset: {
                behavior: 'scenario-start',
                pose: simulatorPose(0, 0, 0),
            },
        },
        scoringRubric: commonRubric({
            curbDistance: { target: 0.3, min: 0.15, max: 0.45, seriousMax: 0.8 },
            gapCentering: { maxLongitudinalOffset: 0.55, seriousLongitudinalOffset: 1.1 },
        }),
        feedbackRules: [
            {
                id: 'wide-from-curb',
                trigger: 'curb-distance-high',
                message: 'Finish closer to the curb by holding the reverse turn slightly longer before counter-steering.',
            },
            {
                id: 'curb-contact',
                trigger: 'curb-contact',
                message: 'Begin counter-steering earlier and reduce speed before the rear wheel reaches the curb line.',
            },
            {
                id: 'front-clearance',
                trigger: 'front-obstacle-clearance-low',
                message: 'Pause and check the front corner before steering away from the curb.',
            },
        ],
    },
    perpendicular: {
        id: 'perpendicular',
        title: 'Perpendicular Parking',
        summary: 'Turn forward into a 90-degree bay, center between the lines, and stop before the front boundary.',
        maneuverType: 'perpendicular',
        studySteps: [
            {
                id: 'position',
                title: 'Position beside the spot',
                detail: 'Approach wide enough to see both bay lines and keep the target space slightly ahead of the shoulder.',
            },
            {
                id: 'turn-in',
                title: 'Commit to the turn',
                detail: 'Steer smoothly into the bay once the near line reaches the front wheel reference point.',
            },
            {
                id: 'center',
                title: 'Center and stop',
                detail: 'Straighten as the vehicle becomes parallel with bay lines and stop before the front boundary.',
            },
        ],
        referencePoints: [
            {
                id: 'near-line',
                label: 'Near bay line',
                description: 'Use the near bay line crossing the front wheel as the steering cue.',
                point: { x: -2.8, z: 5.6 },
            },
            {
                id: 'front-stop-line',
                label: 'Front stop line',
                description: 'Stop with the front bumper short of the front boundary.',
                point: { x: -4, z: 1.2 },
            },
        ],
        observationPrompts: [
            {
                id: 'cross-traffic',
                timing: 'before turning',
                prompt: 'Check for pedestrians and vehicles crossing behind or beside the target bay.',
            },
            {
                id: 'line-check',
                timing: 'while centering',
                prompt: 'Check both side mirrors to keep equal space from bay lines.',
            },
        ],
        phases: [
            phase('position', 'Position beside the spot', 3, 10, -Math.PI / 2),
            phase('turn-in', 'Turn into the space', -2, 6, Math.PI),
            phase('center', 'Center in the spot', -4, 3.5, Math.PI),
        ],
        scenario: {
            startPose: simulatorPose(3, 10, -Math.PI / 2),
            goalZone: {
                id: 'perpendicular-goal',
                type: 'oriented-box',
                center: { x: -4, z: 3.5, yaw: Math.PI },
                size: { width: 2.7, length: 5.4 },
                positionTolerance: { x: 0.35, z: 0.45 },
                headingTolerance: 0.12,
            },
            boundaries: [
                line('left-bay-line', 'line', { x: -5.35, z: 1 }, { x: -5.35, z: 6.5 }),
                line('right-bay-line', 'line', { x: -2.65, z: 1 }, { x: -2.65, z: 6.5 }),
                line('front-stop-line', 'line', { x: -5.35, z: 1 }, { x: -2.65, z: 1 }),
            ],
            obstacles: [
                vehicle('left-parked-car', 'adjacent-vehicle', -6.7, 3.5, Math.PI),
                vehicle('right-parked-car', 'adjacent-vehicle', -1.3, 3.5, Math.PI),
            ],
            markers: [
                line('bay-left-marker', 'bay-line', { x: -5.35, z: 1 }, { x: -5.35, z: 6.5 }),
                line('bay-right-marker', 'bay-line', { x: -2.65, z: 1 }, { x: -2.65, z: 6.5 }),
            ],
            allowedDirections: ['forward', 'reverse'],
            reset: {
                behavior: 'scenario-start',
                pose: simulatorPose(3, 10, -Math.PI / 2),
            },
        },
        scoringRubric: commonRubric({
            bayCentering: { maxLateralOffset: 0.35, seriousLateralOffset: 0.75 },
            frontBoundaryClearance: { min: 0.25, max: 1.1, seriousUnder: 0 },
        }),
        feedbackRules: [
            {
                id: 'late-turn',
                trigger: 'right-line-close',
                message: 'Start the turn earlier or approach with more space from the bay mouth.',
            },
            {
                id: 'over-front-line',
                trigger: 'front-boundary-crossing',
                message: 'Brake sooner and use a slower roll once the car straightens in the bay.',
            },
            {
                id: 'off-center',
                trigger: 'bay-lateral-offset',
                message: 'Use both mirrors and straighten when the side gaps become equal.',
            },
        ],
    },
    angle: {
        id: 'angle',
        title: 'Angle Parking',
        summary: 'Enter an angled bay in one smooth forward movement while matching the painted bay heading.',
        maneuverType: 'angle',
        studySteps: [
            {
                id: 'approach-angle',
                title: 'Approach along the aisle',
                detail: 'Keep the car slow and position wide enough to see the angled bay opening.',
            },
            {
                id: 'roll-in',
                title: 'Roll into the bay',
                detail: 'Steer when the near line reaches the mirror reference and let the car follow the bay angle.',
            },
            {
                id: 'settle',
                title: 'Settle straight in the angle',
                detail: 'Straighten along the bay heading and stop centered before the front marker.',
            },
        ],
        referencePoints: [
            {
                id: 'mirror-cue',
                label: 'Mirror-to-line cue',
                description: 'Begin steering when the near angled line reaches the side mirror.',
                point: { x: 0.1, z: 4.1 },
            },
            {
                id: 'angle-heading',
                label: 'Bay heading',
                description: 'Final vehicle heading should match the angled painted lines.',
                pose: { x: -2, z: 7, yaw: 3 * Math.PI / 4 },
            },
        ],
        observationPrompts: [
            {
                id: 'aisle-check',
                timing: 'before leaving the aisle',
                prompt: 'Check for vehicles passing in the aisle before steering into the bay.',
            },
            {
                id: 'pedestrian-check',
                timing: 'while rolling in',
                prompt: 'Scan the front of the bay for pedestrians or carts.',
            },
        ],
        phases: [
            phase('approach', 'Approach at an angle', 2, 2, 3 * Math.PI / 4),
            phase('roll-in', 'Roll into the angled space', -1, 5, 3 * Math.PI / 4),
            phase('settle', 'Settle in the spot', -2, 7, 3 * Math.PI / 4),
        ],
        scenario: {
            startPose: simulatorPose(2, 2, 3 * Math.PI / 4),
            goalZone: {
                id: 'angle-goal',
                type: 'oriented-box',
                center: { x: -2, z: 7, yaw: 3 * Math.PI / 4 },
                size: { width: 2.7, length: 5.2 },
                positionTolerance: { x: 0.35, z: 0.45 },
                headingTolerance: 0.12,
            },
            boundaries: [
                line('angle-left-line', 'line', { x: -1.12, z: 9.79 }, { x: -4.79, z: 6.12 }),
                line('angle-right-line', 'line', { x: 0.79, z: 7.88 }, { x: -2.88, z: 4.21 }),
                line('angle-front-line', 'line', { x: -2.88, z: 4.21 }, { x: -4.79, z: 6.12 }),
            ],
            obstacles: [
                vehicle('angle-left-car', 'adjacent-vehicle', -4.02, 9.02, 3 * Math.PI / 4),
                vehicle('angle-right-car', 'adjacent-vehicle', 0.02, 4.98, 3 * Math.PI / 4),
            ],
            markers: [
                line('angle-left-marker', 'bay-line', { x: -1.12, z: 9.79 }, { x: -4.79, z: 6.12 }),
                line('angle-right-marker', 'bay-line', { x: 0.79, z: 7.88 }, { x: -2.88, z: 4.21 }),
            ],
            allowedDirections: ['forward', 'reverse'],
            reset: {
                behavior: 'scenario-start',
                pose: simulatorPose(2, 2, 3 * Math.PI / 4),
            },
        },
        scoringRubric: commonRubric({
            bayCentering: { maxLateralOffset: 0.35, seriousLateralOffset: 0.75 },
            angleHeadingMatch: { maxError: 0.12, seriousError: 0.35 },
        }),
        feedbackRules: [
            {
                id: 'shallow-entry',
                trigger: 'heading-too-shallow',
                message: 'Turn in with a little more steering angle so the car matches the bay heading sooner.',
            },
            {
                id: 'deep-entry',
                trigger: 'front-boundary-close',
                message: 'Reduce speed and stop as soon as the bonnet aligns with the front marker.',
            },
            {
                id: 'side-line-close',
                trigger: 'bay-line-clearance-low',
                message: 'Approach wider before turn-in to avoid crowding the near bay line.',
            },
        ],
    },
    reverseBay: {
        id: 'reverseBay',
        title: 'Reverse Bay Parking',
        summary: 'Back into a marked bay using controlled reverse steering, then finish centered and square between the lines.',
        maneuverType: 'reverseBay',
        studySteps: [
            {
                id: 'pull-past',
                title: 'Pull past the target bay',
                detail: 'Stop far enough forward that the rear axle can swing toward the bay without clipping the near line.',
            },
            {
                id: 'reverse-lock',
                title: 'Reverse on steering lock',
                detail: 'Check all around, then reverse slowly while steering toward the bay opening.',
            },
            {
                id: 'unwind',
                title: 'Unwind as the car squares',
                detail: 'Straighten when both bay lines appear parallel in the mirrors.',
            },
            {
                id: 'final-adjust',
                title: 'Make one controlled correction if needed',
                detail: 'Use a short pull-forward only if it improves centering without crossing the bay lines.',
            },
        ],
        referencePoints: [
            {
                id: 'rear-axle-cue',
                label: 'Rear axle cue',
                description: 'Start steering when the rear axle is just past the near bay line.',
                point: { x: 2.2, z: 7.2 },
            },
            {
                id: 'mirror-parallel-lines',
                label: 'Parallel mirror lines',
                description: 'Straighten when the bay lines look parallel in both mirrors.',
                pose: { x: -1.5, z: 5.2, yaw: Math.PI },
            },
        ],
        observationPrompts: [
            {
                id: 'all-around-check',
                timing: 'before reversing',
                prompt: 'Complete a full all-around observation before the car starts moving backward.',
            },
            {
                id: 'rear-zone-check',
                timing: 'while reversing',
                prompt: 'Look through the rear window and mirrors to confirm the bay remains clear.',
            },
        ],
        phases: [
            phase('pull-past', 'Pull past the target bay', 3, 10, -Math.PI / 2),
            phase('reverse-turn', 'Reverse toward the bay opening', 1.2, 7.5, -2.4),
            phase('square-up', 'Square the vehicle between the lines', -1.6, 5.4, Math.PI),
            phase('settle', 'Settle at the back of the bay', -3.8, 3.5, Math.PI),
        ],
        scenario: {
            startPose: simulatorPose(3, 10, -Math.PI / 2),
            goalZone: {
                id: 'reverse-bay-goal',
                type: 'oriented-box',
                center: { x: -3.8, z: 3.5, yaw: Math.PI },
                size: { width: 2.7, length: 5.4 },
                positionTolerance: { x: 0.35, z: 0.45 },
                headingTolerance: 0.12,
            },
            boundaries: [
                line('reverse-left-bay-line', 'line', { x: -5.15, z: 1 }, { x: -5.15, z: 6.6 }),
                line('reverse-right-bay-line', 'line', { x: -2.45, z: 1 }, { x: -2.45, z: 6.6 }),
                line('reverse-back-line', 'line', { x: -5.15, z: 1 }, { x: -2.45, z: 1 }),
            ],
            obstacles: [
                vehicle('reverse-left-car', 'adjacent-vehicle', -6.5, 3.4, Math.PI),
                vehicle('reverse-right-car', 'adjacent-vehicle', -1.1, 3.4, Math.PI),
            ],
            markers: [
                line('reverse-left-marker', 'bay-line', { x: -5.15, z: 1 }, { x: -5.15, z: 6.6 }),
                line('reverse-right-marker', 'bay-line', { x: -2.45, z: 1 }, { x: -2.45, z: 6.6 }),
                { id: 'rear-stop-marker', type: 'stop-point', point: { x: -3.8, z: 1.25 } },
            ],
            allowedDirections: ['reverse', 'forward'],
            reset: {
                behavior: 'scenario-start',
                pose: simulatorPose(3, 10, -Math.PI / 2),
            },
        },
        scoringRubric: commonRubric({
            bayCentering: { maxLateralOffset: 0.3, seriousLateralOffset: 0.7 },
            rearBoundaryClearance: { min: 0.25, max: 1.0, seriousUnder: 0 },
        }),
        feedbackRules: [
            {
                id: 'missed-bay-mouth',
                trigger: 'entry-angle-too-wide',
                message: 'Begin the reverse steering earlier or pull farther past the bay before reversing.',
            },
            {
                id: 'line-crossing',
                trigger: 'bay-line-crossing',
                message: 'Stop, pull forward slightly, and reduce steering lock before reversing again.',
            },
            {
                id: 'too-many-corrections',
                trigger: 'correction-count',
                message: 'Make one deliberate correction instead of several small shuffles.',
            },
        ],
    },
    curbJudgment: {
        id: 'curbJudgment',
        title: 'Curb Judgment',
        summary: 'Approach and stop alongside a curb with accurate lateral distance, smooth speed control, and no curb contact.',
        maneuverType: 'curbJudgment',
        studySteps: [
            {
                id: 'approach-slowly',
                title: 'Approach slowly beside the curb',
                detail: 'Use walking pace and hold the vehicle nearly parallel before making small steering corrections.',
            },
            {
                id: 'judge-gap',
                title: 'Judge the side gap',
                detail: 'Use the mirror and bonnet reference to keep a consistent gap without staring at the curb.',
            },
            {
                id: 'stop-parallel',
                title: 'Stop parallel',
                detail: 'Stop with wheels straight, close to the curb, and clear of the boundary line.',
            },
        ],
        referencePoints: [
            {
                id: 'mirror-gap',
                label: 'Mirror curb gap',
                description: 'The curb should sit just outside the lower mirror edge at the final stop.',
                point: { x: -1.15, z: 5.8 },
            },
            {
                id: 'bonnet-reference',
                label: 'Bonnet reference',
                description: 'Use a fixed point on the bonnet to track the curb without drifting onto it.',
                pose: { x: -0.8, z: 6, yaw: 0 },
            },
        ],
        observationPrompts: [
            {
                id: 'left-mirror-check',
                timing: 'during approach',
                prompt: 'Check the curb-side mirror briefly, then return your eyes to the direction of travel.',
            },
            {
                id: 'rear-traffic-check',
                timing: 'before stopping',
                prompt: 'Check mirrors for following traffic before braking to a stop.',
            },
        ],
        phases: [
            phase('approach', 'Approach parallel to the curb', 2, 0, 0),
            phase('close-gap', 'Ease toward the target curb gap', 0.4, 3, -0.18),
            phase('settle-gap', 'Straighten at the target distance', -0.8, 6, 0),
        ],
        scenario: {
            startPose: simulatorPose(2, 0, 0),
            goalZone: {
                id: 'curb-judgment-goal',
                type: 'oriented-box',
                center: { x: -0.8, z: 6, yaw: 0 },
                size: { width: 2.3, length: 4.8 },
                positionTolerance: { x: 0.2, z: 0.5 },
                headingTolerance: 0.1,
            },
            boundaries: [
                line('judgment-curb-line', 'line', { x: -2.0, z: -1 }, { x: -2.0, z: 8 }),
                line('lane-limit-line', 'line', { x: 2.4, z: -1 }, { x: 2.4, z: 8 }),
            ],
            obstacles: [
                cone('front-curb-cone', -1.95, 7.8),
                cone('rear-curb-cone', -1.95, -0.8),
            ],
            markers: [
                line('judgment-curb-marker', 'curb', { x: -2.0, z: -1 }, { x: -2.0, z: 8 }),
                { id: 'target-gap-marker', type: 'clearance-band', point: { x: -1.15, z: 6 } },
            ],
            allowedDirections: ['forward', 'reverse'],
            reset: {
                behavior: 'scenario-start',
                pose: simulatorPose(2, 0, 0),
            },
        },
        scoringRubric: commonRubric({
            curbDistance: { target: 0.3, min: 0.15, max: 0.45, seriousMax: 0.75 },
            parallelHeading: { maxError: 0.1, seriousError: 0.3 },
        }),
        feedbackRules: [
            {
                id: 'too-far',
                trigger: 'curb-distance-high',
                message: 'Move in earlier with a smaller steering input and keep the car parallel before stopping.',
            },
            {
                id: 'too-close',
                trigger: 'curb-distance-low',
                message: 'Straighten sooner and leave a visible mirror gap before the wheels reach the curb.',
            },
            {
                id: 'speed-high',
                trigger: 'approach-speed-high',
                message: 'Use walking pace so small steering changes do not become large side movements.',
            },
        ],
    },
};

import { test, expect } from '@playwright/test';

async function scoreAttempt(page, lessonKey, attempt, lessonOverrides = {}) {
    await page.goto('/', { waitUntil: 'networkidle' });
    return page.evaluate(async ({ lessonKey: key, attempt: attemptInput, lessonOverrides: overrides }) => {
        const [{ LESSONS }, { scoreParkingAttempt }] = await Promise.all([
            import('/src/lessons/lessonData.js'),
            import('/src/lessons/ParkingScorer.js'),
        ]);
        const lesson = { ...LESSONS[key], ...overrides };
        return scoreParkingAttempt(lesson, attemptInput);
    }, { lessonKey, attempt, lessonOverrides });
}

async function scoreProductionLessonsAtGoal(page) {
    await page.goto('/', { waitUntil: 'networkidle' });
    return page.evaluate(async () => {
        const [{ LESSONS }, { scoreParkingAttempt }] = await Promise.all([
            import('/src/lessons/lessonData.js'),
            import('/src/lessons/ParkingScorer.js'),
        ]);

        return Object.fromEntries(Object.entries(LESSONS).map(([key, lesson]) => {
            const goal = lesson.scenario.goalZone.center;
            const observationChecks = Object.fromEntries(
                lesson.observationPrompts.map(prompt => [prompt.id, true])
            );
            const result = scoreParkingAttempt(lesson, {
                finalPose: { x: goal.x, z: goal.z, yaw: goal.yaw },
                maxSpeedKmh: lesson.scoringRubric.speedControl.maxSpeed - 0.2,
                corrections: 0,
                contacts: [],
                boundaryCrossings: [],
                observationChecks,
                harshInputCount: 0,
            });
            return [key, result];
        }));
    });
}

async function scoreWithDynamicLesson(page, lessonFactoryKey, buildInput) {
    await page.goto('/', { waitUntil: 'networkidle' });
    return page.evaluate(async ({ key, buildInputSource }) => {
        const [{ LESSONS }, { scoreParkingAttempt }] = await Promise.all([
            import('/src/lessons/lessonData.js'),
            import('/src/lessons/ParkingScorer.js'),
        ]);
        const build = new Function(
            'LESSONS',
            'scoreParkingAttempt',
            `return (${buildInputSource})(LESSONS, scoreParkingAttempt);`
        );
        const built = build(LESSONS, scoreParkingAttempt);
        if (built.scored !== undefined) {
            return built;
        }
        return scoreParkingAttempt(built.lesson, built.attempt);
    }, { key: lessonFactoryKey, buildInputSource: buildInput.toString() });
}

function expectViolation(result, code, severity) {
    expect(result.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({ code, severity }),
    ]));
}

test('perfect attempts pass for every production parking maneuver', async ({ page }) => {
    const results = await scoreProductionLessonsAtGoal(page);

    expect(Object.keys(results)).toEqual([
        'parallel',
        'perpendicular',
        'angle',
        'reverseBay',
        'curbJudgment',
    ]);

    for (const result of Object.values(results)) {
        expect(result.passed).toBe(true);
        expect(result.classification).toBe('pass');
        expect(result.score.total).toBe(100);
        expect(result.violations).toEqual([]);
    }
});

test('final pose outside the lesson goal zone is a serious position fault', async ({ page }) => {
    const result = await scoreAttempt(page, 'parallel', {
        finalPose: { x: 4, z: 6, yaw: 0 },
        maxSpeedKmh: 1.2,
        corrections: 0,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'traffic-check': true, 'front-swing-check': true },
    });

    expect(result.passed).toBe(false);
    expect(result.classification).toBe('serious');
    expectViolation(result, 'final-position-outside', 'serious');
    expect(result.score.breakdown.finalPosition.error).toBeGreaterThan(0.9);
});

test('heading errors use normalized angle difference around the pi boundary', async ({ page }) => {
    const result = await scoreWithDynamicLesson(page, 'parallel', (LESSONS) => {
        const lesson = {
            ...LESSONS.parallel,
            observationPrompts: [],
            scenario: {
                ...LESSONS.parallel.scenario,
                goalZone: {
                    ...LESSONS.parallel.scenario.goalZone,
                    center: { x: -4, z: 6, yaw: Math.PI - 0.04 },
                    headingTolerance: 0.12,
                },
            },
        };
        const attempt = {
            finalPose: { x: -4, z: 6, yaw: -Math.PI + 0.04 },
            maxSpeedKmh: 1,
            corrections: 0,
            contacts: [],
            boundaryCrossings: [],
            observationChecks: {},
        };
        return { lesson, attempt };
    });

    expect(result.passed).toBe(true);
    expect(result.classification).toBe('pass');
    expect(result.score.breakdown.heading.error).toBeCloseTo(0.08, 2);
});

test('heading beyond the rubric serious threshold fails the attempt', async ({ page }) => {
    const result = await scoreAttempt(page, 'angle', {
        finalPose: { x: -2, z: 7, yaw: (3 * Math.PI / 4) + 0.5 },
        maxSpeedKmh: 1.2,
        corrections: 0,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'aisle-check': true, 'pedestrian-check': true },
    });

    expect(result.passed).toBe(false);
    expect(result.classification).toBe('serious');
    expectViolation(result, 'heading-error', 'serious');
});

test('curb contacts and boundary crossings are serious and use lesson feedback rules', async ({ page }) => {
    const contactResult = await scoreAttempt(page, 'parallel', {
        finalPose: { x: -4, z: 6, yaw: 0 },
        maxSpeedKmh: 1.2,
        corrections: 0,
        contacts: [{ targetId: 'curb-line', type: 'curb' }],
        boundaryCrossings: [],
        observationChecks: { 'traffic-check': true, 'front-swing-check': true },
    });

    expect(contactResult.passed).toBe(false);
    expectViolation(contactResult, 'curb-contact', 'serious');
    expect(contactResult.feedback).toEqual(expect.arrayContaining([
        expect.objectContaining({
            id: 'curb-contact',
            message: 'Begin counter-steering earlier and reduce speed before the rear wheel reaches the curb line.',
        }),
    ]));

    const boundaryResult = await scoreAttempt(page, 'perpendicular', {
        finalPose: { x: -4, z: 3.5, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 0,
        contacts: [],
        boundaryCrossings: [{ boundaryId: 'front-stop-line' }],
        observationChecks: { 'cross-traffic': true, 'line-check': true },
    });

    expect(boundaryResult.passed).toBe(false);
    expectViolation(boundaryResult, 'front-boundary-crossing', 'serious');
    expect(boundaryResult.feedback).toEqual(expect.arrayContaining([
        expect.objectContaining({
            id: 'over-front-line',
            message: 'Brake sooner and use a slower roll once the car straightens in the bay.',
        }),
    ]));
});

test('excessive speed and harsh controls produce speed-control violations', async ({ page }) => {
    const result = await scoreAttempt(page, 'reverseBay', {
        finalPose: { x: -3.8, z: 3.4, yaw: Math.PI },
        maxSpeedKmh: 3.4,
        corrections: 0,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'all-around-check': true, 'rear-zone-check': true },
        harshInputCount: 4,
    });

    expect(result.passed).toBe(false);
    expect(result.classification).toBe('serious');
    expectViolation(result, 'speed-too-high', 'minor');
    expectViolation(result, 'harsh-control-inputs', 'serious');
    expect(result.score.breakdown.speedControl.maxSpeedKmh).toBe(3.4);
});

test('excessive correction attempts follow lesson rubric thresholds', async ({ page }) => {
    const minorResult = await scoreAttempt(page, 'perpendicular', {
        finalPose: { x: -4, z: 3.5, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 2,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'cross-traffic': true, 'line-check': true },
    });

    expect(minorResult.passed).toBe(true);
    expect(minorResult.classification).toBe('minor');
    expectViolation(minorResult, 'correction-count', 'minor');

    const seriousResult = await scoreAttempt(page, 'perpendicular', {
        finalPose: { x: -4, z: 3.5, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 4,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'cross-traffic': true, 'line-check': true },
    });

    expect(seriousResult.passed).toBe(false);
    expect(seriousResult.classification).toBe('serious');
    expectViolation(seriousResult, 'correction-count', 'serious');
});

test('reverse bay correction faults surface the lesson feedback rule', async ({ page }) => {
    const result = await scoreAttempt(page, 'reverseBay', {
        finalPose: { x: -3.8, z: 3.4, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 2,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'all-around-check': true, 'rear-zone-check': true },
        harshInputCount: 0,
    });

    expect(result.classification).toBe('minor');
    expectViolation(result, 'correction-count', 'minor');
    expect(result.feedback).toEqual(expect.arrayContaining([
        expect.objectContaining({
            id: 'too-many-corrections',
            trigger: 'correction-count',
            message: 'Make one deliberate correction instead of several small shuffles.',
        }),
    ]));
});

test('reverse bay rear boundary clearance is measured by the scorer', async ({ page }) => {
    const closeResult = await scoreAttempt(page, 'reverseBay', {
        finalPose: { x: -3.8, z: 3.4, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 0,
        rearBoundaryClearance: 0.1,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'all-around-check': true, 'rear-zone-check': true },
        harshInputCount: 0,
    });

    expect(closeResult.passed).toBe(true);
    expect(closeResult.classification).toBe('minor');
    expectViolation(closeResult, 'rear-boundary-close', 'minor');
    expect(closeResult.score.breakdown.alignment.checks).toEqual(expect.arrayContaining([
        expect.objectContaining({ name: 'rearBoundaryClearance', value: 0.1 }),
    ]));

    const crossingResult = await scoreAttempt(page, 'reverseBay', {
        finalPose: { x: -3.8, z: 3.4, yaw: Math.PI },
        maxSpeedKmh: 1.2,
        corrections: 0,
        rearBoundaryClearance: -0.05,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'all-around-check': true, 'rear-zone-check': true },
        harshInputCount: 0,
    });

    expect(crossingResult.passed).toBe(false);
    expect(crossingResult.classification).toBe('serious');
    expectViolation(crossingResult, 'rear-boundary-crossing', 'serious');
});

test('missing observation checks are minor faults tied to prompt IDs', async ({ page }) => {
    const result = await scoreAttempt(page, 'curbJudgment', {
        finalPose: { x: -0.8, z: 6, yaw: 0 },
        maxSpeedKmh: 1.2,
        corrections: 0,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'left-mirror-check': true },
    });

    expect(result.passed).toBe(true);
    expect(result.classification).toBe('minor');
    expect(result.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({
            code: 'observation-missed',
            severity: 'minor',
            path: 'attempt.observationChecks.rear-traffic-check',
        }),
    ]));
});

test('minor-only faults exceeding the pass limit escalate to serious failure scoring', async ({ page }) => {
    const result = await scoreWithDynamicLesson(page, 'parallel', (LESSONS) => {
        const lesson = {
            ...LESSONS.parallel,
            feedbackRules: [],
            scoringRubric: {
                ...LESSONS.parallel.scoringRubric,
                classification: {
                    ...LESSONS.parallel.scoringRubric.classification,
                    passMaxMinorFaults: 1,
                    seriousFailureScore: 17,
                },
            },
        };
        const attempt = {
            finalPose: { x: -4, z: 6, yaw: 0 },
            maxSpeedKmh: 1.2,
            corrections: 0,
            contacts: [],
            boundaryCrossings: [],
            observationChecks: {},
            harshInputCount: 0,
        };
        return { lesson, attempt };
    });

    expect(result.passed).toBe(false);
    expect(result.classification).toBe('serious');
    expect(result.score.total).toBe(17);
    expect(result.score.minorFaults).toBe(2);
    expect(result.score.seriousFaults).toBe(0);
    expect(result.violations.every(violation => violation.severity === 'minor')).toBe(true);
});

test('ordinary malformed attempt inputs return structured invalid-attempt errors', async ({ page }) => {
    const emptyResult = await scoreAttempt(page, 'parallel', {});

    expect(emptyResult.passed).toBe(false);
    expect(emptyResult.classification).toBe('invalid');
    expect(emptyResult.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({
            code: 'invalid-attempt',
            severity: 'serious',
            path: 'attempt.finalPose',
        }),
    ]));

    const invalidNumberResult = await scoreAttempt(page, 'parallel', {
        finalPose: { x: '-4', z: 6, yaw: 0 },
        maxSpeedKmh: Infinity,
        corrections: NaN,
        contacts: [],
        boundaryCrossings: [],
        observationChecks: { 'traffic-check': true, 'front-swing-check': true },
    });

    expect(invalidNumberResult.passed).toBe(false);
    expect(invalidNumberResult.classification).toBe('invalid');
    expect(invalidNumberResult.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: 'invalid-attempt', path: 'attempt.finalPose.x' }),
        expect.objectContaining({ code: 'invalid-attempt', path: 'attempt.maxSpeedKmh' }),
        expect.objectContaining({ code: 'invalid-attempt', path: 'attempt.corrections' }),
    ]));
});

test('missing optional rubric dimensions are skipped without mutating inputs', async ({ page }) => {
    const result = await scoreWithDynamicLesson(page, 'parallel', (LESSONS) => {
        const lesson = {
            ...LESSONS.parallel,
            observationPrompts: [],
            scoringRubric: {
                finalPosition: LESSONS.parallel.scoringRubric.finalPosition,
                heading: LESSONS.parallel.scoringRubric.heading,
                classification: LESSONS.parallel.scoringRubric.classification,
            },
        };
        const attempt = {
            finalPose: { x: -4, z: 6, yaw: 0 },
        };
        const before = JSON.stringify({ lesson, attempt });
        const scored = scoreParkingAttempt(lesson, attempt);
        const after = JSON.stringify({ lesson, attempt });
        return { scored, unchanged: before === after };
    });

    expect(result.scored.passed).toBe(true);
    expect(result.scored.classification).toBe('pass');
    expect(result.unchanged).toBe(true);
});

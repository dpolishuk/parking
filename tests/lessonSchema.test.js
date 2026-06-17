import { test, expect } from '@playwright/test';

async function loadLessonModules(page) {
    await page.goto('/', { waitUntil: 'networkidle' });
    return page.evaluate(async () => {
        const [{ LESSONS }, schema] = await Promise.all([
            import('/src/lessons/lessonData.js'),
            import('/src/lessons/lessonSchema.js'),
        ]);
        return {
            lessons: LESSONS,
            requiredManeuverTypes: schema.REQUIRED_MANEUVERS,
            productionResult: schema.validateLessons(LESSONS),
        };
    });
}

function baseLesson(overrides = {}) {
    const lesson = {
        id: 'fixture-parallel',
        title: 'Fixture Parallel',
        summary: 'Fixture lesson used for schema validation.',
        maneuverType: 'parallel',
        studySteps: [
            { id: 'mirror-signal', title: 'Mirror and signal', detail: 'Check traffic and prepare to stop.' },
        ],
        referencePoints: [
            { id: 'rear-bumper', label: 'Rear bumper alignment', description: 'Line up with the reference car bumper.' },
        ],
        observationPrompts: [
            { id: 'blind-spot', timing: 'before reversing', prompt: 'Check mirrors and blind spots.' },
        ],
        phases: [
            { id: 'align', caption: 'Align with the vehicle ahead', carPose: { x: 0, z: 0, yaw: 0 } },
            { id: 'finish', caption: 'Finish centered in the space', carPose: { x: -3, z: 5, yaw: 0 } },
        ],
        scenario: {
            startPose: { x: 0, y: 1, z: 0, yaw: 0 },
            goalZone: {
                id: 'parallel-goal',
                center: { x: -3, z: 5, yaw: 0 },
                size: { width: 2.6, length: 6.2 },
                headingTolerance: 0.15,
                positionTolerance: { x: 0.35, z: 0.45 },
            },
            boundaries: [
                { id: 'curb-line', type: 'line', from: { x: -5, z: -1 }, to: { x: -5, z: 8 } },
            ],
            obstacles: [
                { id: 'front-car', type: 'vehicle', pose: { x: -3, z: 8.2, yaw: 0 }, size: { width: 1.9, length: 4.5 } },
            ],
            markers: [
                { id: 'curb', type: 'curb', from: { x: -5, z: -1 }, to: { x: -5, z: 8 } },
            ],
            allowedDirections: ['reverse', 'forward'],
            reset: { behavior: 'scenario-start', pose: { x: 0, y: 1, z: 0, yaw: 0 } },
        },
        scoringRubric: {
            finalPosition: { maxOffset: 0.45, seriousOffset: 0.9 },
            heading: { maxError: 0.15, seriousError: 0.35 },
            alignment: { curbDistance: { target: 0.3, min: 0.15, max: 0.45, seriousMax: 0.8 } },
            speedControl: { maxSpeed: 2.2, harshInputLimit: 3 },
            corrections: { minorFaultAfter: 1, seriousFaultAfter: 3 },
            violations: { collision: 'serious', curbContact: 'serious', boundaryCrossing: 'serious' },
            classification: { passMaxMinorFaults: 2, minorFaultMaxScore: 84, seriousFailureScore: 0 },
        },
        feedbackRules: [
            { id: 'too-far-from-curb', trigger: 'curb-distance-high', message: 'Finish closer to the curb without touching it.' },
        ],
    };

    return { ...lesson, ...overrides };
}

async function validateFixture(page, lesson) {
    await page.goto('/', { waitUntil: 'networkidle' });
    return page.evaluate(async (fixture) => {
        const { validateLesson } = await import('/src/lessons/lessonSchema.js');
        return validateLesson(fixture, fixture?.id ?? 'fixture');
    }, lesson);
}

function expectError(result, path, code) {
    expect(result.valid).toBe(false);
    expect(result.errors).toEqual(expect.arrayContaining([
        expect.objectContaining({ path, code }),
    ]));
}

test('production lessons validate and cover required parking maneuvers', async ({ page }) => {
    const { lessons, requiredManeuverTypes, productionResult } = await loadLessonModules(page);

    expect(productionResult).toEqual(expect.objectContaining({ valid: true, errors: [] }));
    expect(Object.keys(lessons)).toHaveLength(requiredManeuverTypes.length);

    const maneuverTypes = Object.values(lessons).map(lesson => lesson.maneuverType);
    expect(new Set(maneuverTypes)).toEqual(new Set(requiredManeuverTypes));
});

test('schema reports empty lesson maps without throwing', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const result = await page.evaluate(async () => {
        const { validateLessons } = await import('/src/lessons/lessonSchema.js');
        return validateLessons({});
    });

    expectError(result, 'lessons', 'required');
});

test('schema rejects missing title with a specific path', async ({ page }) => {
    const lesson = baseLesson({ title: '' });
    const result = await validateFixture(page, lesson);

    expectError(result, 'fixture-parallel.title', 'required');
});

test('schema rejects empty study steps', async ({ page }) => {
    const lesson = baseLesson({ studySteps: [] });
    const result = await validateFixture(page, lesson);

    expectError(result, 'fixture-parallel.studySteps', 'required');
});

test('schema rejects empty phases and duplicate phase IDs', async ({ page }) => {
    const emptyResult = await validateFixture(page, baseLesson({ phases: [] }));
    expectError(emptyResult, 'fixture-parallel.phases', 'required');

    const duplicateResult = await validateFixture(page, baseLesson({
        phases: [
            { id: 'align', caption: 'Align', carPose: { x: 0, z: 0, yaw: 0 } },
            { id: 'align', caption: 'Finish', carPose: { x: 1, z: 1, yaw: 0 } },
        ],
    }));
    expectError(duplicateResult, 'fixture-parallel.phases[1].id', 'duplicate');
});

test('schema rejects missing scenario goal zone and scoring rubric', async ({ page }) => {
    const noGoalResult = await validateFixture(page, baseLesson({
        scenario: {
            ...baseLesson().scenario,
            goalZone: undefined,
        },
    }));
    expectError(noGoalResult, 'fixture-parallel.scenario.goalZone', 'required');

    const noRubricResult = await validateFixture(page, baseLesson({ scoringRubric: undefined }));
    expectError(noRubricResult, 'fixture-parallel.scoringRubric', 'required');
});

test('schema rejects non-finite and non-number geometry values', async ({ page }) => {
    const result = await validateFixture(page, baseLesson({
        phases: [
            { id: 'align', caption: 'Align', carPose: { x: 0, z: '1', yaw: 0 } },
            { id: 'finish', caption: 'Finish', carPose: { x: Infinity, z: 5, yaw: NaN } },
        ],
        scenario: {
            ...baseLesson().scenario,
            startPose: { x: 0, y: 1, z: 0, yaw: Number.POSITIVE_INFINITY },
        },
    }));

    expectError(result, 'fixture-parallel.phases[0].carPose.z', 'finite-number');
    expectError(result, 'fixture-parallel.phases[1].carPose.x', 'finite-number');
    expectError(result, 'fixture-parallel.phases[1].carPose.yaw', 'finite-number');
    expectError(result, 'fixture-parallel.scenario.startPose.yaw', 'finite-number');
});

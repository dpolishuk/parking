import { test, expect } from '@playwright/test';

const REQUIRED_CASES = [
    ['parallel', 'Parallel'],
    ['perpendicular', 'Perpendicular'],
    ['angle', 'Angle'],
    ['reverseBay', 'Reverse Bay'],
    ['curbJudgment', 'Curb'],
];

const PARALLEL_PASS_ATTEMPT = {
    finalPose: { x: -4, z: 6, yaw: 0 },
    maxSpeedKmh: 1.4,
    harshInputCount: 0,
    corrections: 1,
    curbDistance: 0.3,
    gapLongitudinalOffset: 0,
    contacts: [],
    boundaryCrossings: [],
    observationChecks: {
        'traffic-check': true,
        'front-swing-check': true,
    },
};

const CURB_SERIOUS_ATTEMPT = {
    finalPose: { x: 1.5, z: 0, yaw: 0.8 },
    maxSpeedKmh: 5.5,
    harshInputCount: 5,
    corrections: 5,
    curbDistance: 1.1,
    contacts: [{ targetId: 'judgment-curb-line' }],
    boundaryCrossings: [{ boundaryId: 'judgment-curb-line' }],
    observationChecks: {},
};

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__lessonsAppTestApi?.isReady(), null, { timeout: 5000 });
}

async function getLessonSnapshot(page, key) {
    return page.evaluate(async (lessonKey) => {
        const { LESSONS } = await import('/src/lessons/lessonData.js');
        const lesson = LESSONS[lessonKey];
        return {
            summary: lesson.summary,
            studySteps: lesson.studySteps.map(step => ({
                title: step.title,
                detail: step.detail,
            })),
            referencePoints: lesson.referencePoints.map(point => ({
                label: point.label,
                description: point.description,
            })),
            observationPrompts: lesson.observationPrompts.map(prompt => ({
                timing: prompt.timing,
                prompt: prompt.prompt,
            })),
            scenario: {
                goalZone: lesson.scenario.goalZone,
                boundary: lesson.scenario.boundaries[0],
                boundaryIds: lesson.scenario.boundaries.map(boundary => boundary.id),
                marker: lesson.scenario.markers[0],
                markerIds: lesson.scenario.markers.map(marker => marker.id),
                obstacle: lesson.scenario.obstacles[0],
                obstacleIds: lesson.scenario.obstacles.map(obstacle => obstacle.id),
            },
        };
    }, key);
}

function extractNumbers(value) {
    return (value.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

test('lessons page loads without console errors', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
    });

    await waitForLessonsApp(page);

    if (errors.length > 0) {
        throw new Error(`Console errors detected:\n${errors.join('\n')}`);
    }
});

test('narrow test API is exposed', async ({ page }) => {
    await waitForLessonsApp(page);
    const ready = await page.evaluate(() => window.__lessonsAppTestApi?.isReady());
    expect(ready).toBe(true);
});

test('case selector buttons exist for all required lessons', async ({ page }) => {
    await waitForLessonsApp(page);
    const count = await page.evaluate(() => window.__lessonsAppTestApi.getSelectorButtonCount());
    expect(count).toBe(REQUIRED_CASES.length);
});

for (const [key, titleSubstring] of REQUIRED_CASES) {
    test(`switching ${key} case updates title`, async ({ page }) => {
        await waitForLessonsApp(page);
        await page.click(`button[data-case="${key}"]`);
        await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getTitle())).toContain(titleSubstring);
    });
}

for (const [key] of REQUIRED_CASES) {
    test(`selecting ${key} renders study content and scenario guidance`, async ({ page }) => {
        await waitForLessonsApp(page);
        const lesson = await getLessonSnapshot(page, key);

        await page.click(`button[data-case="${key}"]`);

        await expect(page.locator('[data-testid="lesson-summary"]')).toContainText(lesson.summary);

        const studySteps = page.locator('[data-testid="study-steps"] li');
        await expect(studySteps).toHaveCount(lesson.studySteps.length);
        await expect(studySteps.first()).toContainText(lesson.studySteps[0].title);
        await expect(studySteps.first()).toContainText(lesson.studySteps[0].detail);

        const referencePoints = page.locator('[data-testid="reference-points"] li');
        await expect(referencePoints).toHaveCount(lesson.referencePoints.length);
        await expect(referencePoints.first()).toContainText(lesson.referencePoints[0].label);
        await expect(referencePoints.first()).toContainText(lesson.referencePoints[0].description);

        const observationPrompts = page.locator('[data-testid="observation-prompts"] li');
        await expect(observationPrompts).toHaveCount(lesson.observationPrompts.length);
        await expect(observationPrompts.first()).toContainText(lesson.observationPrompts[0].timing);
        await expect(observationPrompts.first()).toContainText(lesson.observationPrompts[0].prompt);

        const scenarioTargets = page.locator('[data-testid="scenario-targets"]');
        await expect(scenarioTargets).toContainText(lesson.scenario.goalZone.id);
        await expect(scenarioTargets).toContainText(lesson.scenario.boundary.id);
        await expect(scenarioTargets).toContainText(lesson.scenario.marker.id);
        await expect(scenarioTargets).toContainText(lesson.scenario.obstacle.id);
    });
}

test('switching lessons replaces study content and target guidance', async ({ page }) => {
    await waitForLessonsApp(page);
    const parallel = await getLessonSnapshot(page, 'parallel');
    const curb = await getLessonSnapshot(page, 'curbJudgment');

    await page.click('button[data-case="parallel"]');
    await expect(page.locator('[data-testid="study-steps"]')).toContainText(parallel.studySteps[0].title);
    await expect(page.locator('[data-testid="scenario-targets"]')).toContainText(parallel.scenario.goalZone.id);

    await page.click('button[data-case="curbJudgment"]');

    const studyText = await page.locator('[data-testid="study-steps"]').textContent();
    const targetText = await page.locator('[data-testid="scenario-targets"]').textContent();

    expect(studyText).toContain(curb.studySteps[0].title);
    expect(studyText).not.toContain(parallel.studySteps[0].title);
    expect(targetText).toContain(curb.scenario.goalZone.id);
    expect(targetText).not.toContain(parallel.scenario.goalZone.id);
});

for (const [key] of REQUIRED_CASES) {
    test(`diagram scenario overlays are finite and data-driven for ${key}`, async ({ page }) => {
        await waitForLessonsApp(page);
        const lesson = await getLessonSnapshot(page, key);

        await page.click(`button[data-case="${key}"]`);

        const goal = page.locator('[data-testid="scenario-goal-zone"]');
        await expect(goal).toHaveCount(1);
        const goalAttrs = await goal.evaluate(el => ({
            id: el.getAttribute('data-scenario-id'),
            x: Number(el.getAttribute('x')),
            y: Number(el.getAttribute('y')),
            width: Number(el.getAttribute('width')),
            height: Number(el.getAttribute('height')),
            transform: el.getAttribute('transform') ?? '',
        }));
        expect(goalAttrs.id).toBe(lesson.scenario.goalZone.id);
        expect(goalAttrs.x).toBeCloseTo(-lesson.scenario.goalZone.size.width / 2, 3);
        expect(goalAttrs.y).toBeCloseTo(-lesson.scenario.goalZone.size.length / 2, 3);
        expect(goalAttrs.width).toBeCloseTo(lesson.scenario.goalZone.size.width, 3);
        expect(goalAttrs.height).toBeCloseTo(lesson.scenario.goalZone.size.length, 3);
        expect(extractNumbers(goalAttrs.transform)[0]).toBeCloseTo(lesson.scenario.goalZone.center.x, 3);
        expect(extractNumbers(goalAttrs.transform)[1]).toBeCloseTo(-lesson.scenario.goalZone.center.z, 3);

        const boundary = page.locator(`[data-testid="scenario-boundary"][data-scenario-id="${lesson.scenario.boundary.id}"]`);
        await expect(boundary).toHaveCount(1);
        const boundaryAttrs = await boundary.evaluate(el => ({
            x1: Number(el.getAttribute('x1')),
            y1: Number(el.getAttribute('y1')),
            x2: Number(el.getAttribute('x2')),
            y2: Number(el.getAttribute('y2')),
        }));
        expect(boundaryAttrs.x1).toBeCloseTo(lesson.scenario.boundary.from.x, 3);
        expect(boundaryAttrs.y1).toBeCloseTo(-lesson.scenario.boundary.from.z, 3);
        expect(boundaryAttrs.x2).toBeCloseTo(lesson.scenario.boundary.to.x, 3);
        expect(boundaryAttrs.y2).toBeCloseTo(-lesson.scenario.boundary.to.z, 3);

        await expect(page.locator('[data-testid="scenario-boundary"]')).toHaveCount(lesson.scenario.boundaryIds.length);
        await expect(page.locator('[data-testid="scenario-marker"]')).toHaveCount(lesson.scenario.markerIds.length);
        await expect(page.locator('[data-testid="scenario-obstacle"]')).toHaveCount(lesson.scenario.obstacleIds.length);

        for (const id of [
            ...lesson.scenario.boundaryIds,
            ...lesson.scenario.markerIds,
            ...lesson.scenario.obstacleIds,
        ]) {
            await expect(page.locator(`[data-scenario-id="${id}"]`)).toHaveCount(1);
        }

        const obstacle = page.locator(`[data-testid="scenario-obstacle"][data-scenario-id="${lesson.scenario.obstacle.id}"]`);
        const obstacleTransform = await obstacle.evaluate(el => el.getAttribute('transform') ?? '');
        expect(extractNumbers(obstacleTransform)[0]).toBeCloseTo(lesson.scenario.obstacle.pose.x, 3);
        expect(extractNumbers(obstacleTransform)[1]).toBeCloseTo(-lesson.scenario.obstacle.pose.z, 3);

        const overlays = await page.locator('svg [data-scenario-overlay="true"]').evaluateAll(els =>
            els.map(el => ({
                tagName: el.tagName.toLowerCase(),
                id: el.getAttribute('data-scenario-id'),
                values: Array.from(el.attributes)
                    .flatMap(attr => (attr.value.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi) ?? []).map(Number)),
            }))
        );
        expect(overlays.length).toBeGreaterThan(0);
        for (const overlay of overlays) {
            expect(overlay.id).toBeTruthy();
            expect(overlay.values.length).toBeGreaterThan(0);
            for (const value of overlay.values) {
                expect(Number.isFinite(value)).toBe(true);
            }
        }
    });
}

test('index links to lessons', async ({ page }) => {
    await page.goto('/', { waitUntil: 'networkidle' });
    const link = page.locator('a[href="lessons.html"]');
    await expect(link).toHaveCount(1);
});

test('cartoon car SVG element exists after selecting a case', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    const car = page.locator('[data-testid="cartoon-car"]');
    await expect(car).toHaveCount(1);
});

for (const [key] of REQUIRED_CASES) {
    test(`diagram renders finite wheel tracks for ${key}`, async ({ page }) => {
        await waitForLessonsApp(page);
        await page.click(`button[data-case="${key}"]`);

        const tracks = page.locator('[data-testid="wheel-track"]');
        await expect(tracks).toHaveCount(4);

        const trackData = await tracks.evaluateAll(els =>
            els.map(el => {
                const points = el.getAttribute('points') ?? '';
                return points.trim().split(/\s+/).filter(Boolean).map(pair => {
                    const [x, y] = pair.split(',').map(Number);
                    return { x, y };
                });
            })
        );

        for (const points of trackData) {
            expect(points.length).toBeGreaterThan(0);
            for (const p of points) {
                expect(Number.isFinite(p.x)).toBe(true);
                expect(Number.isFinite(p.y)).toBe(true);
            }
        }
    });
}

test('wheel track polylines render after selecting a case', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    const tracks = page.locator('[data-testid="wheel-track"]');
    await expect(tracks).toHaveCount(4);

    // Each track must have finite points inside the SVG viewBox (-8,-12,16,18).
    const trackData = await tracks.evaluateAll(els =>
        els.map(el => {
            const points = el.getAttribute('points') ?? '';
            const pairs = points.trim().split(/\s+/).filter(Boolean).map(pair => {
                const [x, y] = pair.split(',').map(Number);
                return { x, y };
            });
            return { points: pairs, stroke: el.getAttribute('stroke') };
        })
    );

    expect(trackData.length).toBe(4);
    for (const track of trackData) {
        expect(track.points.length).toBeGreaterThan(0);
        for (const p of track.points) {
            expect(Number.isFinite(p.x)).toBe(true);
            expect(Number.isFinite(p.y)).toBe(true);
            expect(p.x).toBeGreaterThanOrEqual(-8);
            expect(p.x).toBeLessThanOrEqual(8);
            expect(p.y).toBeGreaterThanOrEqual(-12);
            expect(p.y).toBeLessThanOrEqual(6);
        }
    }
});

test('front wheels of cartoon car rotate according to path curvature', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    // Phase 1 is the curved reverse segment where Ackermann steering is visible.
    await page.locator('[data-testid="phase-scrubber"]').fill('1');

    const frontRotations = await page.evaluate(() => {
        const markers = document.querySelectorAll('[data-testid="cartoon-car"] [data-axle="front"]');
        return Array.from(markers).map(el => {
            const transform = el.getAttribute('transform') ?? '';
            const match = transform.match(/rotate\(([-\d.]+)\)/);
            return match ? parseFloat(match[1]) : 0;
        });
    });

    expect(frontRotations.length).toBe(2);
    // On a curved segment the Ackermann-correct left and right rotations must differ.
    const min = Math.min(...frontRotations);
    const max = Math.max(...frontRotations);
    expect(max - min).toBeGreaterThan(0.01);
});

test('reverse segment front wheels of cartoon car point into the turn', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    // Phase 1 is the reverse left turn; its curvature makes the front wheels steer right.
    await page.locator('[data-testid="phase-scrubber"]').fill('1');

    const avgRotation = await page.evaluate(() => {
        const avg = (key) => {
            const markers = document.querySelectorAll(`[data-testid="cartoon-car"] [data-wheel="${key}"]`);
            const rotations = Array.from(markers).map(el => {
                const transform = el.getAttribute('transform') ?? '';
                const match = transform.match(/rotate\(([-\d.]+)\)/);
                return match ? parseFloat(match[1]) : 0;
            });
            return rotations.reduce((a, b) => a + b, 0) / rotations.length;
        };
        return { fl: avg('fl'), fr: avg('fr') };
    });

    // Parallel parking reverses into a left turn; with the reverse-segment
    // steering sign fixed, the front wheels steer right, so the front-right
    // wheel (inner wheel of the right turn) rotates more than the front-left.
    expect(avgRotation.fl).toBeLessThan(avgRotation.fr);
});

test('clicking Play advances the animation', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPhaseIndex())).toBe(0);

    await page.click('button[data-testid="play-button"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPhaseIndex()), {
        timeout: 5000,
    }).toBeGreaterThan(0);
});

test('seeking to a phase updates the caption', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');

    await page.click('button[data-testid="next-button"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getCaption())).toContain('Turn into the space');
});

test('scrubber has the correct number of phases', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="angle"]');

    const max = await page.evaluate(() => window.__lessonsAppTestApi.getScrubberMax());
    expect(max).toBe(2);
});

test('switching cases resets to the first phase', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    await page.click('button[data-testid="next-button"]');

    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPhaseIndex())).toBe(1);

    await page.click('button[data-case="perpendicular"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPhaseIndex())).toBe(0);

    const caption = await page.evaluate(() => window.__lessonsAppTestApi.getCaption());
    expect(caption).toContain('Position beside the spot');
});

test('practice canvas appears after selecting a case', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    const canvas = page.locator('[data-testid="practice-canvas"]');
    await expect(canvas).toHaveCount(1);
});

test('camera preset buttons exist', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await expect(page.locator('[data-testid="camera-top"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="camera-side"]')).toHaveCount(1);
    await expect(page.locator('[data-testid="camera-driver"]')).toHaveCount(1);
});

test('reset practice car button exists', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await expect(page.locator('[data-testid="practice-reset"]')).toHaveCount(1);
});

for (const [key] of REQUIRED_CASES) {
    test(`switching to ${key} updates practice scene mode`, async ({ page }) => {
        await waitForLessonsApp(page);
        await page.click(`button[data-case="${key}"]`);

        await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeMode())).toBe(key);
    });
}

test('reset returns practice car to current lesson start pose', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    // Drive forward to move the car from its start pose.
    await page.keyboard.down('w');
    await expect.poll(async () => {
        const state = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeChassisState());
        return Math.abs(state.x) + Math.abs(state.z);
    }, { timeout: 3000 }).toBeGreaterThan(0.5);
    await page.keyboard.up('w');

    await page.click('button[data-testid="practice-reset"]');

    await expect.poll(async () => page.evaluate(() => {
        const state = window.__lessonsAppTestApi.getPracticeChassisState();
        const start = window.__lessonsAppTestApi.getPracticeStartPose();
        return Math.abs(state.x - start.x) + Math.abs(state.z - start.z) + state.v;
    }), { timeout: 3000 }).toBeLessThan(0.1);
});

test('camera presets change active camera name', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    await page.click('button[data-testid="camera-top"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeCameraName())).toBe('topDown');

    await page.click('button[data-testid="camera-side"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeCameraName())).toBe('side');

    await page.click('button[data-testid="camera-driver"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeCameraName())).toBe('driverPOV');
});

test('driving practice car leaves tire trails on all four wheels', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    await page.keyboard.down('w');
    await expect.poll(async () => {
        const state = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailState());
        return Math.min(state.counts.fl, state.counts.fr, state.counts.rl, state.counts.rr);
    }, { timeout: 3000 }).toBeGreaterThan(10);
    await page.keyboard.up('w');

    const trailState = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailState());
    expect(trailState.counts.fl).toBeGreaterThan(10);
    expect(trailState.counts.fr).toBeGreaterThan(10);
    expect(trailState.counts.rl).toBeGreaterThan(10);
    expect(trailState.counts.rr).toBeGreaterThan(10);

    for (const points of Object.values(trailState.points)) {
        expect(points.length).toBeGreaterThan(10);
        for (const p of points) {
            expect(Number.isFinite(p.x)).toBe(true);
            expect(Number.isFinite(p.y)).toBe(true);
            expect(Number.isFinite(p.z)).toBe(true);
        }
    }
});

test('resetting practice car clears tire trails and held keys', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    await page.keyboard.down('w');
    await expect.poll(async () => {
        const state = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailState());
        return state.counts;
    }, { timeout: 3000 }).toEqual(expect.objectContaining({
        fl: expect.any(Number),
        fr: expect.any(Number),
        rl: expect.any(Number),
        rr: expect.any(Number),
    }));

    await page.click('button[data-testid="practice-reset"]');

    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailState()), {
        timeout: 3000,
    }).toEqual({
        counts: { fl: 0, fr: 0, rl: 0, rr: 0 },
        drawRanges: { fl: 0, fr: 0, rl: 0, rr: 0 },
        points: { fl: [], fr: [], rl: [], rr: [] },
    });

    const input = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeInput());
    expect(input).toEqual({ throttle: 0, brake: 0, steer: 0, reset: false });
});

test('evaluating a practice attempt renders scorer classification and breakdown', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    const result = await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), PARALLEL_PASS_ATTEMPT);

    expect(result.classification).toBe('pass');
    expect(result.score.breakdown.finalPosition.checked).toBe(true);
    expect(result.score.breakdown.heading.checked).toBe(true);
    expect(result.score.breakdown.speedControl.checked).toBe(true);
    expect(result.score.breakdown.corrections.checked).toBe(true);
    expect(result.score.breakdown.observations.checked).toBe(true);

    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Pass');
    await expect(page.locator('[data-testid="practice-score-total"]')).toContainText('100 / 100');

    const breakdown = page.locator('[data-testid="practice-score-breakdown"]');
    await expect(breakdown).toContainText('Final position');
    await expect(breakdown).toContainText('Heading');
    await expect(breakdown).toContainText('Speed/control');
    await expect(breakdown).toContainText('Corrections');
    await expect(breakdown).toContainText('Observation');
});

test('lesson switch clears stale score result and evaluates against the selected lesson', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), PARALLEL_PASS_ATTEMPT);
    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Pass');

    await page.click('button[data-case="perpendicular"]');

    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Not evaluated');
    const cleared = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeScoreResult());
    expect(cleared).toBeNull();

    const result = await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), PARALLEL_PASS_ATTEMPT);

    expect(result.classification).toBe('serious');
    expect(result.violations.some(violation => violation.code === 'heading-error')).toBe(true);
    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Serious failure');
});

test('injected serious attempt renders violations and corrective feedback', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="curbJudgment"]');

    const result = await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), CURB_SERIOUS_ATTEMPT);

    expect(result.classification).toBe('serious');
    expect(result.violations.some(violation => violation.code === 'curb-distance-high')).toBe(true);
    expect(result.feedback.some(item => item.trigger === 'curb-distance-high')).toBe(true);

    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Serious failure');
    await expect(page.locator('[data-testid="practice-score-violations"]')).toContainText('Final curb distance is much too large.');
    await expect(page.locator('[data-testid="practice-score-feedback"]')).toContainText('Move in earlier');

    await page.click('button[data-testid="practice-reset"]');
    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Not evaluated');
    const cleared = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeScoreResult());
    expect(cleared).toBeNull();
});

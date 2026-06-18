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
                boundaries: lesson.scenario.boundaries,
                boundary: lesson.scenario.boundaries[0],
                boundaryIds: lesson.scenario.boundaries.map(boundary => boundary.id),
                markers: lesson.scenario.markers,
                marker: lesson.scenario.markers[0],
                markerIds: lesson.scenario.markers.map(marker => marker.id),
                obstacles: lesson.scenario.obstacles,
                obstacle: lesson.scenario.obstacles[0],
                obstacleIds: lesson.scenario.obstacles.map(obstacle => obstacle.id),
            },
        };
    }, key);
}

function extractNumbers(value) {
    return (value.match(/-?\d+(?:\.\d+)?(?:e[-+]?\d+)?/gi) ?? []).map(Number);
}

function expectTransformToMatchPose(transform, pose) {
    const numbers = extractNumbers(transform);
    expect(numbers[0]).toBeCloseTo(pose.x, 3);
    expect(numbers[1]).toBeCloseTo(-pose.z, 3);
    expect(numbers[2]).toBeCloseTo(-(pose.yaw * 180) / Math.PI, 3);
}

async function expectScoreDomCleared(page) {
    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Not evaluated');
    await expect(page.locator('[data-testid="practice-score-total"]')).toContainText('-- / 100');
    await expect.poll(async () => page.locator('[data-testid="practice-score-breakdown"]').textContent()).toBe('');
    await expect.poll(async () => page.locator('[data-testid="practice-score-violations"]').textContent()).toBe('');
    await expect.poll(async () => page.locator('[data-testid="practice-score-feedback"]').textContent()).toBe('');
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
        expectTransformToMatchPose(goalAttrs.transform, lesson.scenario.goalZone.center);

        await expect(page.locator('[data-testid="scenario-boundary"]')).toHaveCount(lesson.scenario.boundaries.length);
        for (const expected of lesson.scenario.boundaries) {
            const boundary = page.locator(`[data-testid="scenario-boundary"][data-scenario-id="${expected.id}"]`);
            await expect(boundary).toHaveCount(1);
            const attrs = await boundary.evaluate(el => ({
                x1: Number(el.getAttribute('x1')),
                y1: Number(el.getAttribute('y1')),
                x2: Number(el.getAttribute('x2')),
                y2: Number(el.getAttribute('y2')),
            }));
            expect(attrs.x1).toBeCloseTo(expected.from.x, 3);
            expect(attrs.y1).toBeCloseTo(-expected.from.z, 3);
            expect(attrs.x2).toBeCloseTo(expected.to.x, 3);
            expect(attrs.y2).toBeCloseTo(-expected.to.z, 3);
        }

        await expect(page.locator('[data-testid="scenario-marker"]')).toHaveCount(lesson.scenario.markers.length);
        for (const expected of lesson.scenario.markers) {
            const marker = page.locator(`[data-testid="scenario-marker"][data-scenario-id="${expected.id}"]`);
            await expect(marker).toHaveCount(1);
            const attrs = await marker.evaluate(el => ({
                tagName: el.tagName.toLowerCase(),
                x1: Number(el.getAttribute('x1')),
                y1: Number(el.getAttribute('y1')),
                x2: Number(el.getAttribute('x2')),
                y2: Number(el.getAttribute('y2')),
                cx: Number(el.getAttribute('cx')),
                cy: Number(el.getAttribute('cy')),
            }));

            if (expected.from && expected.to) {
                expect(attrs.tagName).toBe('line');
                expect(attrs.x1).toBeCloseTo(expected.from.x, 3);
                expect(attrs.y1).toBeCloseTo(-expected.from.z, 3);
                expect(attrs.x2).toBeCloseTo(expected.to.x, 3);
                expect(attrs.y2).toBeCloseTo(-expected.to.z, 3);
            } else {
                expect(attrs.tagName).toBe('circle');
                expect(attrs.cx).toBeCloseTo(expected.point.x, 3);
                expect(attrs.cy).toBeCloseTo(-expected.point.z, 3);
            }
        }

        await expect(page.locator('[data-testid="scenario-obstacle"]')).toHaveCount(lesson.scenario.obstacles.length);
        for (const expected of lesson.scenario.obstacles) {
            const obstacle = page.locator(`[data-testid="scenario-obstacle"][data-scenario-id="${expected.id}"]`);
            await expect(obstacle).toHaveCount(1);
            const attrs = await obstacle.evaluate(el => ({
                transform: el.getAttribute('transform') ?? '',
                vehicleBody: el.querySelector('rect') ? {
                    x: Number(el.querySelector('rect').getAttribute('x')),
                    y: Number(el.querySelector('rect').getAttribute('y')),
                    width: Number(el.querySelector('rect').getAttribute('width')),
                    height: Number(el.querySelector('rect').getAttribute('height')),
                } : null,
                conePoints: el.querySelector('polygon')?.getAttribute('points') ?? '',
            }));
            expectTransformToMatchPose(attrs.transform, expected.pose);

            if (expected.type === 'vehicle') {
                expect(attrs.vehicleBody).toEqual(expect.objectContaining({
                    x: expect.any(Number),
                    y: expect.any(Number),
                    width: expect.any(Number),
                    height: expect.any(Number),
                }));
                expect(attrs.vehicleBody.x).toBeCloseTo(-expected.size.width / 2, 3);
                expect(attrs.vehicleBody.y).toBeCloseTo(-expected.size.length / 2, 3);
                expect(attrs.vehicleBody.width).toBeCloseTo(expected.size.width, 3);
                expect(attrs.vehicleBody.height).toBeCloseTo(expected.size.length, 3);
            } else if (expected.type === 'cone') {
                const points = attrs.conePoints.trim().split(/\s+/).map(pair => pair.split(',').map(Number));
                const radius = expected.size.width / 2;
                expect(points).toHaveLength(3);
                expect(points[0][0]).toBeCloseTo(0, 3);
                expect(points[0][1]).toBeCloseTo(-radius, 3);
                expect(points[1][0]).toBeCloseTo(radius, 3);
                expect(points[1][1]).toBeCloseTo(radius, 3);
                expect(points[2][0]).toBeCloseTo(-radius, 3);
                expect(points[2][1]).toBeCloseTo(radius, 3);
            }
        }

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

test('live yaw-zero practice footprint is long along world z like scorer geometry', async ({ page }) => {
    await waitForLessonsApp(page);

    const footprint = await page.evaluate(async () => {
        const container = document.createElement('div');
        container.id = `practice-yaw-footprint-${Date.now()}`;
        Object.assign(container.style, {
            position: 'fixed',
            left: '-10000px',
            top: '0',
            width: '480px',
            height: '320px',
        });
        document.body.appendChild(container);

        const [{ PracticeScene }, THREE] = await Promise.all([
            import('/src/lessons/PracticeScene.js'),
            import('three'),
        ]);
        const practice = new PracticeScene(container.id, 'parallel');

        try {
            await new Promise(requestAnimationFrame);
            practice.setVehiclePoseForTest({ x: 0, z: 0, yaw: 0 });
            await new Promise(requestAnimationFrame);

            const box = new THREE.Box3().setFromObject(practice.carMesh.chassis);
            const finalPose = practice.getFinalPose();
            return {
                finalPose,
                xExtent: box.max.x - box.min.x,
                zExtent: box.max.z - box.min.z,
            };
        } finally {
            if (practice.trailManager?.scene && typeof practice.trailManager.scene.remove !== 'function') {
                practice.trailManager.scene.remove = () => {};
            }
            practice.dispose();
            container.remove();
        }
    });

    expect(footprint.finalPose.yaw).toBeCloseTo(0, 3);
    expect(footprint.zExtent).toBeGreaterThan(4.0);
    expect(footprint.xExtent).toBeLessThan(2.2);
    expect(footprint.zExtent).toBeGreaterThan(footprint.xExtent + 1.5);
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
        return Math.min(state.counts.fl, state.counts.fr, state.counts.rl, state.counts.rr);
    }, { timeout: 3000 }).toBeGreaterThan(10);

    const preResetTrailState = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailState());
    expect(preResetTrailState.counts.fl).toBeGreaterThan(10);
    expect(preResetTrailState.counts.fr).toBeGreaterThan(10);
    expect(preResetTrailState.counts.rl).toBeGreaterThan(10);
    expect(preResetTrailState.counts.rr).toBeGreaterThan(10);

    await page.click('button[data-testid="practice-reset"]');

    await page.evaluate(() => new Promise(requestAnimationFrame));
    await page.evaluate(() => new Promise(requestAnimationFrame));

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

test('live practice snapshot reports obstacle footprint contact when center is outside obstacle box', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="angle"]');
    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() === 'angle', null, { timeout: 5000 });

    const overlapCase = await page.evaluate(async () => {
        const { LESSONS } = await import('/src/lessons/lessonData.js');
        const obstacle = LESSONS.angle.scenario.obstacles[0];
        const centerOffsetPastObstacleLength = (obstacle.size.length / 2) + 0.25;
        const localZ = -centerOffsetPastObstacleLength;
        return {
            obstacleId: obstacle.id,
            localZ,
            obstacleHalfLength: obstacle.size.length / 2,
            pose: {
                x: obstacle.pose.x - localZ * Math.sin(obstacle.pose.yaw),
                z: obstacle.pose.z + localZ * Math.cos(obstacle.pose.yaw),
                yaw: obstacle.pose.yaw,
            },
        };
    });
    expect(Math.abs(overlapCase.localZ)).toBeGreaterThan(overlapCase.obstacleHalfLength);

    await page.evaluate((pose) => {
        window.__lessonsAppTestApi.setPracticePose(pose);
    }, overlapCase.pose);

    const snapshot = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeAttemptSnapshot());
    expect(snapshot.contacts).toEqual(expect.arrayContaining([
        expect.objectContaining({
            targetId: overlapCase.obstacleId,
            obstacleId: overlapCase.obstacleId,
        }),
    ]));
});

test('slight live goal-zone miss is scored as final position instead of boundary crossing', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');
    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() === 'perpendicular', null, { timeout: 5000 });

    await page.evaluate(async () => {
        const { LESSONS } = await import('/src/lessons/lessonData.js');
        const goal = LESSONS.perpendicular.scenario.goalZone;
        const longitudinalLimit = (goal.size.length / 2) + goal.positionTolerance.z;
        window.__lessonsAppTestApi.setPracticePose({
            x: goal.center.x,
            z: goal.center.z + longitudinalLimit + 0.1,
            yaw: goal.center.yaw,
        });
    });

    const snapshot = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeAttemptSnapshot());
    expect(snapshot.boundaryCrossings).toEqual([]);

    const scoredSnapshot = {
        ...snapshot,
        observationChecks: {
            'cross-traffic': true,
            'line-check': true,
        },
    };
    const result = await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), scoredSnapshot);

    expect(result.classification).toBe('minor');
    expect(result.score.breakdown.boundaries.count).toBe(0);
    expect(result.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({
            code: 'final-position-outside',
            severity: 'minor',
            path: 'attempt.finalPose',
        }),
    ]));
    expect(result.violations.some(violation => violation.path?.startsWith('attempt.boundaryCrossings'))).toBe(false);
});

test('production goal poses are clean and passable in the live practice scene', async ({ page }) => {
    await waitForLessonsApp(page);

    for (const [key] of REQUIRED_CASES) {
        await page.click(`button[data-case="${key}"]`);
        await page.waitForFunction(
            lessonKey => window.__lessonsAppTestApi.getPracticeMode() === lessonKey,
            key,
            { timeout: 5000 }
        );
        await page.evaluate(async (lessonKey) => {
            const { LESSONS } = await import('/src/lessons/lessonData.js');
            window.__lessonsAppTestApi.resetPracticeCar();
            for (const check of document.querySelectorAll('[data-testid="observation-check"]')) {
                check.checked = true;
                check.dispatchEvent(new Event('change', { bubbles: true }));
            }
            window.__lessonsAppTestApi.setPracticePose(LESSONS[lessonKey].scenario.goalZone.center);
        }, key);

        const snapshot = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeAttemptSnapshot());
        expect(snapshot.contacts, `${key} goal-pose contacts`).toEqual([]);
        expect(snapshot.boundaryCrossings, `${key} goal-pose boundary crossings`).toEqual([]);

        const result = await page.evaluate(() => window.__lessonsAppTestApi.evaluatePracticeAttempt());
        expect(result.passed, `${key} goal-pose passed`).toBe(true);
        expect(result.classification, `${key} goal-pose classification`).toBe('pass');
    }
});

test('live practice attempt keeps accumulated boundary incidents after returning to a clean goal pose', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');
    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() === 'perpendicular', null, { timeout: 5000 });

    const result = await page.evaluate(async () => {
        const { LESSONS } = await import('/src/lessons/lessonData.js');
        window.__lessonsAppTestApi.resetPracticeCar();
        for (const check of document.querySelectorAll('[data-testid="observation-check"]')) {
            check.checked = true;
            check.dispatchEvent(new Event('change', { bubbles: true }));
        }

        const crossingPose = { x: -4, z: 0.8, yaw: Math.PI };
        window.__lessonsAppTestApi.setPracticePose(crossingPose);
        window.__lessonsAppTestApi.setPracticePose(crossingPose);
        const crossingSnapshot = window.__lessonsAppTestApi.getPracticeAttemptSnapshot();

        window.__lessonsAppTestApi.setPracticePose(LESSONS.perpendicular.scenario.goalZone.center);
        const recoveredSnapshot = window.__lessonsAppTestApi.getPracticeAttemptSnapshot();
        const score = window.__lessonsAppTestApi.evaluatePracticeAttempt();

        return { crossingSnapshot, recoveredSnapshot, score };
    });

    expect(result.crossingSnapshot.boundaryCrossings).toEqual(expect.arrayContaining([
        expect.objectContaining({ boundaryId: 'front-stop-line' }),
    ]));
    expect(result.recoveredSnapshot.contacts).toEqual([]);
    expect(result.recoveredSnapshot.boundaryCrossings.filter(
        crossing => crossing.boundaryId === 'front-stop-line'
    )).toHaveLength(1);
    expect(result.score.passed).toBe(false);
    expect(result.score.classification).toBe('serious');
    expect(result.score.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: 'front-boundary-crossing', severity: 'serious' }),
    ]));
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

test('live practice snapshot reports a scenario line crossing to the scorer', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');
    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() === 'perpendicular', null, { timeout: 5000 });

    await page.evaluate(() => {
        window.__lessonsAppTestApi.setPracticePose({ x: -4, z: 0.8, yaw: Math.PI });
    });

    const snapshot = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeAttemptSnapshot());
    expect(snapshot.boundaryCrossings).toEqual(expect.arrayContaining([
        expect.objectContaining({ boundaryId: 'front-stop-line' }),
    ]));

    const result = await page.evaluate(() => window.__lessonsAppTestApi.evaluatePracticeAttempt());
    expect(result.passed).toBe(false);
    expect(result.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: 'front-boundary-crossing', severity: 'serious' }),
    ]));
    await expect(page.locator('[data-testid="practice-score-violations"]')).toContainText('Vehicle crossed a lesson boundary.');
});

test('live observation checklist defaults unchecked and reaches the scorer UI', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    const checks = page.locator('[data-testid="observation-check"]');
    await expect(checks).toHaveCount(2);
    await expect(checks.nth(0)).not.toBeChecked();
    await expect(checks.nth(1)).not.toBeChecked();

    await page.click('button[data-testid="practice-evaluate"]');

    const result = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeScoreResult());
    expect(result.violations).toEqual(expect.arrayContaining([
        expect.objectContaining({ code: 'observation-missed', path: 'attempt.observationChecks.traffic-check' }),
        expect.objectContaining({ code: 'observation-missed', path: 'attempt.observationChecks.front-swing-check' }),
    ]));
    expect(result.score.breakdown.observations.missed).toEqual(['traffic-check', 'front-swing-check']);
    await expect(page.locator('[data-testid="practice-score-breakdown"]')).toContainText('Observation: 2 missed');
    await expect(page.locator('[data-testid="practice-score-violations"]')).toContainText('Required observation check was missed.');

    await checks.nth(0).check();
    await page.click('button[data-testid="practice-evaluate"]');
    const updated = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeScoreResult());
    expect(updated.score.breakdown.observations.missed).toEqual(['front-swing-check']);
});

test('lesson switch clears stale score result and evaluates against the selected lesson', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.evaluate((attempt) => (
        window.__lessonsAppTestApi.evaluatePracticeAttempt(attempt)
    ), PARALLEL_PASS_ATTEMPT);
    await expect(page.locator('[data-testid="practice-score-classification"]')).toContainText('Pass');
    await expect(page.locator('[data-testid="practice-score-total"]')).toContainText('100 / 100');
    await expect(page.locator('[data-testid="practice-score-breakdown"]')).toContainText('Final position');

    await page.click('button[data-case="perpendicular"]');

    await expectScoreDomCleared(page);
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
    await expectScoreDomCleared(page);
    const cleared = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeScoreResult());
    expect(cleared).toBeNull();
});

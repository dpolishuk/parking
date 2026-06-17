import { test, expect } from '@playwright/test';

const REQUIRED_CASES = [
    ['parallel', 'Parallel'],
    ['perpendicular', 'Perpendicular'],
    ['angle', 'Angle'],
    ['reverseBay', 'Reverse Bay'],
    ['curbJudgment', 'Curb'],
];

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__lessonsAppTestApi?.isReady(), null, { timeout: 5000 });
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

import { test, expect } from '@playwright/test';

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

test('case selector buttons exist for all three lessons', async ({ page }) => {
    await waitForLessonsApp(page);
    const count = await page.evaluate(() => window.__lessonsAppTestApi.getSelectorButtonCount());
    expect(count).toBe(3);
});

for (const [key, titleSubstring] of [
    ['parallel', 'Parallel'],
    ['perpendicular', 'Perpendicular'],
    ['angle', 'Angle'],
]) {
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

test('wheel track polylines render after selecting a case', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    const tracks = page.locator('[data-testid="wheel-track"]');
    await expect(tracks).toHaveCount(4);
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

test('switching cases updates practice scene mode', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    let mode = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeMode());
    expect(mode).toBe('parallel');

    await page.click('button[data-case="angle"]');
    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeMode())).toBe('angle');
});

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

test('driving practice car leaves tire trails', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    await page.keyboard.down('w');
    await expect.poll(async () => {
        const counts = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailPointCounts());
        return Math.max(counts.fl, counts.fr, counts.rl, counts.rr);
    }, { timeout: 3000 }).toBeGreaterThan(10);
    await page.keyboard.up('w');
});

test('resetting practice car clears tire trails', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.__lessonsAppTestApi.getPracticeMode() !== null, null, { timeout: 5000 });

    await page.keyboard.down('w');
    await expect.poll(async () => {
        const counts = await page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailPointCounts());
        return Math.max(counts.fl, counts.fr, counts.rl, counts.rr);
    }, { timeout: 3000 }).toBeGreaterThan(10);
    await page.keyboard.up('w');

    await page.click('button[data-testid="practice-reset"]');

    await expect.poll(async () => page.evaluate(() => window.__lessonsAppTestApi.getPracticeTrailPointCounts()), {
        timeout: 3000,
    }).toEqual({ fl: 0, fr: 0, rl: 0, rr: 0 });
});

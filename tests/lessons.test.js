import { test, expect } from '@playwright/test';

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.lessonsApp !== undefined, null, { timeout: 5000 });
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

test('window.lessonsApp is exposed', async ({ page }) => {
    await waitForLessonsApp(page);
    const app = await page.evaluate(() => window.lessonsApp);
    expect(app).not.toBeNull();
});

test('case selector buttons exist for all three lessons', async ({ page }) => {
    await waitForLessonsApp(page);
    const buttons = page.locator('[data-testid="case-selector"] button');
    await expect(buttons).toHaveCount(3);
});

test('switching parallel case updates title', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    const title = await page.locator('#lesson-title').textContent();
    expect(title).toContain('Parallel');
});

test('switching perpendicular case updates title', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');
    const title = await page.locator('#lesson-title').textContent();
    expect(title).toContain('Perpendicular');
});

test('switching angle case updates title', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="angle"]');
    const title = await page.locator('#lesson-title').textContent();
    expect(title).toContain('Angle');
});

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

test('clicking Play advances the animation', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    const phaseIndex = await page.evaluate(() => window.lessonsApp.animator.phaseIndex);
    expect(phaseIndex).toBe(0);

    await page.click('button[data-testid="play-button"]');
    await page.waitForFunction(() => window.lessonsApp.animator.phaseIndex > 0, null, { timeout: 5000 });

    const advancedPhase = await page.evaluate(() => window.lessonsApp.animator.phaseIndex);
    expect(advancedPhase).toBeGreaterThan(0);
});

test('seeking to a phase updates the caption', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');

    await page.click('button[data-testid="next-button"]');
    await page.waitForTimeout(100);

    const caption = await page.locator('#lesson-caption').textContent();
    expect(caption).toContain('Turn into the space');
});

test('scrubber has the correct number of phases', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="angle"]');

    const scrubber = page.locator('input[data-testid="phase-scrubber"]');
    await expect(scrubber).toHaveCount(1);
    const max = await scrubber.evaluate(el => parseInt(el.max, 10));
    expect(max).toBe(2);
});

test('switching cases resets to the first phase', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');
    await page.click('button[data-testid="next-button"]');
    await page.waitForTimeout(100);

    let phaseIndex = await page.evaluate(() => window.lessonsApp.animator.phaseIndex);
    expect(phaseIndex).toBe(1);

    await page.click('button[data-case="perpendicular"]');
    phaseIndex = await page.evaluate(() => window.lessonsApp.animator.phaseIndex);
    expect(phaseIndex).toBe(0);

    const caption = await page.locator('#lesson-caption').textContent();
    expect(caption).toContain('Position beside the spot');
});

test('practice canvas appears after selecting a case', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.lessonsApp.practiceScene !== undefined, null, { timeout: 5000 });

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

    await page.waitForFunction(() => window.lessonsApp.practiceScene !== undefined, null, { timeout: 5000 });

    let mode = await page.evaluate(() => window.lessonsApp.practiceScene.mode);
    expect(mode).toBe('parallel');

    await page.click('button[data-case="angle"]');
    mode = await page.evaluate(() => window.lessonsApp.practiceScene.mode);
    expect(mode).toBe('angle');
});

test('reset returns practice car to current lesson start pose', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="perpendicular"]');

    await page.waitForFunction(() => window.lessonsApp.practiceScene !== undefined, null, { timeout: 5000 });

    // Drive forward to move the car from its start pose.
    await page.keyboard.down('w');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');

    const beforeReset = await page.evaluate(() => {
        const body = window.lessonsApp.practiceScene.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(beforeReset.x) + Math.abs(beforeReset.z)).toBeGreaterThan(0.5);

    await page.click('button[data-testid="practice-reset"]');
    await page.waitForTimeout(1200);

    const afterReset = await page.evaluate(() => {
        const body = window.lessonsApp.practiceScene.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    const startPose = await page.evaluate(() => window.lessonsApp.practiceScene.startPose);

    expect(Math.abs(afterReset.x - startPose.x)).toBeLessThan(0.1);
    expect(Math.abs(afterReset.z - startPose.z)).toBeLessThan(0.1);
    expect(afterReset.v).toBeLessThan(0.1);
});

test('camera presets change active camera name', async ({ page }) => {
    await waitForLessonsApp(page);
    await page.click('button[data-case="parallel"]');

    await page.waitForFunction(() => window.lessonsApp.practiceScene !== undefined, null, { timeout: 5000 });

    await page.click('button[data-testid="camera-top"]');
    let cameraName = await page.evaluate(() => window.lessonsApp.practiceScene.cameraName);
    expect(cameraName).toBe('topDown');

    await page.click('button[data-testid="camera-side"]');
    cameraName = await page.evaluate(() => window.lessonsApp.practiceScene.cameraName);
    expect(cameraName).toBe('side');

    await page.click('button[data-testid="camera-driver"]');
    cameraName = await page.evaluate(() => window.lessonsApp.practiceScene.cameraName);
    expect(cameraName).toBe('driverPOV');
});

import { test, expect } from '@playwright/test';

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__lessonsAppTestApi?.isReady(), null, { timeout: 5000 });
}

test('wheel positions at origin with zero yaw', async ({ page }) => {
    await waitForLessonsApp(page);
    const positions = await page.evaluate(() =>
        window.__lessonsAppTestApi.computeWheelPositions({ x: 0, z: 0, yaw: 0 }, 2.8, 1.6)
    );

    expect(positions.rl.x).toBeCloseTo(-0.8, 10);
    expect(positions.rl.z).toBeCloseTo(-1.4, 10);
    expect(positions.rr.x).toBeCloseTo(0.8, 10);
    expect(positions.rr.z).toBeCloseTo(-1.4, 10);
    expect(positions.fl.x).toBeCloseTo(-0.8, 10);
    expect(positions.fl.z).toBeCloseTo(1.4, 10);
    expect(positions.fr.x).toBeCloseTo(0.8, 10);
    expect(positions.fr.z).toBeCloseTo(1.4, 10);
});

test('wheel positions rotate with yaw', async ({ page }) => {
    await waitForLessonsApp(page);
    const positions = await page.evaluate(() =>
        window.__lessonsAppTestApi.computeWheelPositions({ x: 0, z: 0, yaw: Math.PI / 2 }, 2.8, 1.6)
    );

    // After a +90 deg clockwise turn, the car points toward -x.
    // Front wheels should be near (-1.4, ~0), rear wheels near (1.4, ~0).
    expect(positions.fl.x).toBeCloseTo(-1.4, 10);
    expect(positions.fl.z).toBeCloseTo(-0.8, 10);
    expect(positions.fr.x).toBeCloseTo(-1.4, 10);
    expect(positions.fr.z).toBeCloseTo(0.8, 10);
    expect(positions.rl.x).toBeCloseTo(1.4, 10);
    expect(positions.rl.z).toBeCloseTo(-0.8, 10);
    expect(positions.rr.x).toBeCloseTo(1.4, 10);
    expect(positions.rr.z).toBeCloseTo(0.8, 10);
});

test('Ackermann steering satisfies cotangent rule for left turn', async ({ page }) => {
    await waitForLessonsApp(page);
    const angles = await page.evaluate(() =>
        window.__lessonsAppTestApi.computeAckermannSteering(1 / 5, 2.8, 1.6)
    );

    const wheelbase = 2.8;
    const trackWidth = 1.6;

    // For a left turn the left (inner) wheel steers more sharply.
    expect(angles.fl).toBeGreaterThan(angles.fr);
    expect(angles.fl).toBeGreaterThan(0);
    expect(angles.fr).toBeGreaterThan(0);

    const cotDiff = 1 / Math.tan(angles.fl) - 1 / Math.tan(angles.fr);
    expect(Math.abs(cotDiff)).toBeCloseTo(trackWidth / wheelbase, 5);
});

test('Ackermann steering returns zeros for straight line', async ({ page }) => {
    await waitForLessonsApp(page);
    const angles = await page.evaluate(() =>
        window.__lessonsAppTestApi.computeAckermannSteering(0, 2.8, 1.6)
    );

    expect(angles.fl).toBeCloseTo(0, 10);
    expect(angles.fr).toBeCloseTo(0, 10);
});

test('Ackermann steering satisfies cotangent rule for right turn', async ({ page }) => {
    await waitForLessonsApp(page);
    const angles = await page.evaluate(() =>
        window.__lessonsAppTestApi.computeAckermannSteering(-1 / 5, 2.8, 1.6)
    );

    const wheelbase = 2.8;
    const trackWidth = 1.6;

    // For a right turn the right (inner) wheel steers more sharply (more negative).
    expect(angles.fr).toBeLessThan(angles.fl);
    expect(angles.fr).toBeLessThan(0);
    expect(angles.fl).toBeLessThan(0);

    const cotDiff = 1 / Math.tan(angles.fr) - 1 / Math.tan(angles.fl);
    expect(Math.abs(cotDiff)).toBeCloseTo(trackWidth / wheelbase, 5);
});

test('wheel tracks contain four non-empty arrays for a multi-pose path', async ({ page }) => {
    await waitForLessonsApp(page);
    const tracks = await page.evaluate(() => {
        const poses = [
            { x: 0, z: 0, yaw: 0 },
            { x: 2, z: 2, yaw: Math.PI / 4 },
            { x: 4, z: 0, yaw: Math.PI / 2 },
        ];
        return window.__lessonsAppTestApi.computeWheelTracks(poses, 2.8, 1.6);
    });

    expect(tracks.fl.length).toBe(3);
    expect(tracks.fr.length).toBe(3);
    expect(tracks.rl.length).toBe(3);
    expect(tracks.rr.length).toBe(3);

    for (const key of ['fl', 'fr', 'rl', 'rr']) {
        for (const point of tracks[key]) {
            expect(typeof point.x).toBe('number');
            expect(typeof point.z).toBe('number');
            expect(Number.isFinite(point.x)).toBe(true);
            expect(Number.isFinite(point.z)).toBe(true);
        }
    }
});

import { test, expect } from '@playwright/test';

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__lessonsAppTestApi?.isReady(), null, { timeout: 5000 });
}

test('kinematic path starts and ends at the given poses', async ({ page }) => {
    await waitForLessonsApp(page);
    const result = await page.evaluate(() => {
        const path = window.__lessonsAppTestApi.computeKinematicPath(
            { x: 0, z: 0, yaw: 0 },
            { x: 10, z: 0, yaw: 0 },
            20
        );
        const first = path[0];
        const last = path[path.length - 1];
        return { first, last };
    });

    expect(result.first.x).toBeCloseTo(0);
    expect(result.first.z).toBeCloseTo(0);
    expect(result.first.yaw).toBeCloseTo(0);
    expect(result.last.x).toBeCloseTo(10);
    expect(result.last.z).toBeCloseTo(0);
    expect(result.last.yaw).toBeCloseTo(0);
});

test('kinematic path bends away from straight line when headings differ', async ({ page }) => {
    await waitForLessonsApp(page);
    const result = await page.evaluate(() => {
        const start = { x: 0, z: 0, yaw: 0 };
        const target = { x: 5, z: 0, yaw: -Math.PI / 2 };
        const path = window.__lessonsAppTestApi.computeKinematicPath(start, target, 30);

        const straightMid = { x: (start.x + target.x) / 2, z: (start.z + target.z) / 2 };
        const midIndex = Math.floor(path.length / 2);
        const mid = path[midIndex];
        const midDeviation = Math.hypot(mid.x - straightMid.x, mid.z - straightMid.z);

        let maxDeviation = 0;
        for (const pose of path) {
            maxDeviation = Math.max(maxDeviation, Math.hypot(pose.x - straightMid.x, pose.z - straightMid.z));
        }

        return { midDeviation, maxDeviation };
    });

    expect(result.midDeviation).toBeGreaterThan(0.3);
    expect(result.maxDeviation).toBeGreaterThan(1.5);
});

test('kinematic path yaw aligns with start and end headings', async ({ page }) => {
    await waitForLessonsApp(page);
    const result = await page.evaluate(() => {
        const path = window.__lessonsAppTestApi.computeKinematicPath(
            { x: 0, z: 0, yaw: -Math.PI / 4 },
            { x: 5, z: 5, yaw: Math.PI / 4 },
            24
        );
        const first = path[0];
        const last = path[path.length - 1];
        return { firstYaw: first.yaw, lastYaw: last.yaw };
    });

    expect(result.firstYaw).toBeCloseTo(-Math.PI / 4, 1);
    expect(result.lastYaw).toBeCloseTo(Math.PI / 4, 1);
});

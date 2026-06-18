import { test, expect } from '@playwright/test';

async function waitForLessonsApp(page) {
    await page.goto('/lessons.html', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__lessonsAppTestApi?.isReady(), null, { timeout: 5000 });
}

test('TireTrailManager buffer truncation, clear, dispose, and empty input', async ({ page }) => {
    await waitForLessonsApp(page);
    const results = await page.evaluate(() => window.__lessonsAppTestApi.runTireTrailManagerTests());

    for (const result of results) {
        expect(result.pass, `${result.name}: ${JSON.stringify(result)}`).toBe(true);
    }
});

import { test, expect } from '@playwright/test';

async function waitForApp(page) {
    await page.goto('/', { waitUntil: 'networkidle' });
    await page.waitForFunction(() => window.__appTestApi?.isReady(), null, { timeout: 5000 });
}

test('page loads without console errors and canvas is present', async ({ page }) => {
    const errors = [];
    page.on('pageerror', err => errors.push(err.message));
    page.on('console', msg => {
        if (msg.type() === 'error') {
            errors.push(msg.text());
        }
    });

    await waitForApp(page);

    const canvas = page.locator('canvas');
    await expect(canvas).toHaveCount(1);

    if (errors.length > 0) {
        throw new Error(`Console errors detected:\n${errors.join('\n')}`);
    }
});

test('vehicle chassis rests near ground', async ({ page }) => {
    await waitForApp(page);

    const chassisY = await page.evaluate(() => window.__appTestApi.getChassisY());

    expect(chassisY).not.toBeNull();
    expect(chassisY).toBeGreaterThan(0.4);
    expect(chassisY).toBeLessThan(1.5);
});

test('holding W moves the car forward', async ({ page }) => {
    await waitForApp(page);

    const startX = await page.evaluate(() => window.__appTestApi.getChassisPosition().x);

    await page.keyboard.down('w');
    await expect.poll(async () => {
        const pos = await page.evaluate(() => window.__appTestApi.getChassisPosition());
        return pos.x - startX;
    }, { timeout: 3000 }).toBeGreaterThan(1.5);
    await page.keyboard.up('w');
});

test('pressing R resets the car position', async ({ page }) => {
    await waitForApp(page);

    // Drive forward a bit
    await page.keyboard.down('w');
    await expect.poll(async () => {
        const pos = await page.evaluate(() => window.__appTestApi.getChassisPosition());
        return Math.abs(pos.x) + Math.abs(pos.z);
    }, { timeout: 2000 }).toBeGreaterThan(0.5);
    await page.keyboard.up('w');

    await page.keyboard.press('r');

    await expect.poll(async () => page.evaluate(() => {
        const pos = window.__appTestApi.getChassisPosition();
        return Math.abs(pos.x) + Math.abs(pos.z);
    }), { timeout: 3000 }).toBeLessThan(0.1);
});

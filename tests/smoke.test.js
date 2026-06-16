import { test, expect } from '@playwright/test';

async function waitForApp(page) {
    await page.goto('http://localhost:8000/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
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

    const chassisY = await page.evaluate(() => {
        if (!window.app) return null;
        return window.app.vehicle.getChassisBody().position.y;
    });

    expect(chassisY).not.toBeNull();
    expect(chassisY).toBeGreaterThan(0.4);
    expect(chassisY).toBeLessThan(1.5);
});

test('holding W moves the car forward', async ({ page }) => {
    await waitForApp(page);

    const startX = await page.evaluate(() => window.app.vehicle.getChassisBody().position.x);

    await page.keyboard.down('w');
    await page.waitForTimeout(2000);
    await page.keyboard.up('w');

    const endX = await page.evaluate(() => window.app.vehicle.getChassisBody().position.x);

    expect(endX - startX).toBeGreaterThan(1.5);
});

test('pressing R resets the car position', async ({ page }) => {
    await waitForApp(page);

    // Drive forward a bit
    await page.keyboard.down('w');
    await page.waitForTimeout(1000);
    await page.keyboard.up('w');

    const beforeReset = await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(beforeReset.x) + Math.abs(beforeReset.z)).toBeGreaterThan(0.5);

    await page.keyboard.press('r');
    await page.waitForTimeout(1200);

    const afterReset = await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(afterReset.x)).toBeLessThan(0.1);
    expect(Math.abs(afterReset.z)).toBeLessThan(0.1);
    expect(afterReset.v).toBeLessThan(0.1);
});

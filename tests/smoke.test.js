import { test, expect } from '@playwright/test';

async function waitForApp(page) {
    await page.goto('http://localhost:8000/', { waitUntil: 'networkidle' });
    await page.waitForTimeout(1500);
}

async function waitForParkedState(page) {
    await expect(page.locator('#status-badge')).toContainText('Parked', { timeout: 3000 });
    await page.waitForFunction(() => window.app && window.app.parkingJudge && window.app.parkingJudge.isParked());
    await page.waitForFunction(() => window.app && window.app.replayRecorder && !window.app.replayRecorder.isRecording());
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

test('pressing R resets the car to parallel start position', async ({ page }) => {
    await waitForApp(page);

    // Drive forward a bit
    await page.keyboard.down('w');
    await page.waitForTimeout(1000);
    await page.keyboard.up('w');

    const beforeReset = await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(beforeReset.x) + Math.abs(beforeReset.z - 6)).toBeGreaterThan(0.5);

    await page.keyboard.press('r');
    await page.waitForTimeout(1200);

    const afterReset = await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(afterReset.x)).toBeLessThan(0.1);
    expect(Math.abs(afterReset.z - 6)).toBeLessThan(0.1);
    expect(afterReset.v).toBeLessThan(0.1);
});

test('switching to perpendicular mode creates a visible target zone', async ({ page }) => {
    await waitForApp(page);

    await page.click('#btn-perpendicular');
    await page.waitForTimeout(1000);

    const targetZoneInfo = await page.evaluate(() => {
        const parkingScene = window.app.parkingScene;
        if (!parkingScene || !parkingScene.targetZone) return null;
        const tz = parkingScene.targetZone;
        return {
            isTargetZone: tz.userData.isTargetZone === true,
            visible: tz.visible,
            geometryWidth: tz.geometry.parameters.width,
            geometryHeight: tz.geometry.parameters.height,
        };
    });

    expect(targetZoneInfo).not.toBeNull();
    expect(targetZoneInfo.isTargetZone).toBe(true);
    expect(targetZoneInfo.visible).toBe(true);
    expect(targetZoneInfo.geometryWidth).toBeCloseTo(2.3, 5);
    expect(targetZoneInfo.geometryHeight).toBeCloseTo(4.8, 5);
});

test('pressing R in perpendicular mode resets the car to perpendicular start position', async ({ page }) => {
    await waitForApp(page);

    await page.click('#btn-perpendicular');
    await page.waitForTimeout(1000);

    // Drive forward a bit
    await page.keyboard.down('w');
    await page.waitForTimeout(1000);
    await page.keyboard.up('w');

    await page.keyboard.press('r');
    await page.waitForTimeout(1200);

    const afterReset = await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        return { x: body.position.x, z: body.position.z, v: body.velocity.length() };
    });

    expect(Math.abs(afterReset.x)).toBeLessThan(0.1);
    expect(Math.abs(afterReset.z - 10)).toBeLessThan(0.1);
    expect(afterReset.v).toBeLessThan(0.1);
});

test('switching modes 3 times does not duplicate parking scene meshes', async ({ page }) => {
    await waitForApp(page);

    const initialCount = await page.evaluate(() => window.app.scene.getScene().children.length);

    await page.click('#btn-perpendicular');
    await page.waitForTimeout(500);
    await page.click('#btn-parallel');
    await page.waitForTimeout(500);
    await page.click('#btn-perpendicular');
    await page.waitForTimeout(500);

    const finalCount = await page.evaluate(() => window.app.scene.getScene().children.length);
    const duplicates = await page.evaluate(() => {
        return window.app.scene.getScene().children.filter(o => o.userData.isParkingElement).length;
    });

    expect(Math.abs(finalCount - initialCount)).toBeLessThan(5);
    expect(duplicates).toBeLessThan(30);
});

test('driving into a parked car reduces speed due to collision', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        // Place the car in front of the left parallel parked car, facing it
        body.position.set(-6, 1.0, -3.2);
        body.quaternion.setFromEuler(0, -Math.PI / 2, 0);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await page.waitForTimeout(300);

    const speedBefore = await page.evaluate(() => window.app.vehicle.getCurrentSpeedKmh());

    await page.keyboard.down('w');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');

    const speedAfter = await page.evaluate(() => window.app.vehicle.getCurrentSpeedKmh());

    // After hitting a kinematic parked car the car should slow dramatically
    expect(speedAfter).toBeLessThan(Math.max(speedBefore, 5));
});

test('car GLTF model is loaded, visible, and has clearcoat PBR paint', async ({ page }) => {
    await waitForApp(page);

    const modelInfo = await page.evaluate(() => {
        if (!window.app || !window.app.carModel) return null;
        const root = window.app.carModel.getMesh();
        const meshes = [];
        root.traverse((obj) => {
            if (obj.isMesh && obj.material) {
                meshes.push({
                    name: obj.name,
                    materialType: obj.material.type,
                    clearcoat: obj.material.clearcoat,
                    roughness: obj.material.roughness,
                });
            }
        });
        return {
            rootVisible: root.visible,
            rootHasChildren: root.children.length > 0,
            meshCount: meshes.length,
            hasClearcoat: meshes.some((m) => m.clearcoat >= 0.8),
            hasLowRoughness: meshes.some((m) => m.roughness <= 0.3),
        };
    });

    expect(modelInfo).not.toBeNull();
    expect(modelInfo.rootVisible).toBe(true);
    expect(modelInfo.rootHasChildren).toBe(true);
    expect(modelInfo.meshCount).toBeGreaterThan(0);
    expect(modelInfo.hasClearcoat).toBe(true);
    expect(modelInfo.hasLowRoughness).toBe(true);
});

test('parking success shows Parked badge in parallel mode', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await page.waitForTimeout(800);

    const badgeText = await page.locator('#status-badge').textContent();
    expect(badgeText).toContain('Parked');
});

test('driving into a pole marks collision', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(-3.5, 1.0, -5.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await page.waitForTimeout(300);

    await page.keyboard.down('w');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');

    const hasCollision = await page.evaluate(() => window.app.parkingJudge.hasCollision());
    expect(hasCollision).toBe(true);
});

test('badge transitions through Not parked, Near target, and Parked', async ({ page }) => {
    await waitForApp(page);

    const notParkedText = await page.locator('#status-badge').textContent();
    expect(notParkedText).toContain('Not parked');

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -2.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });
    await page.waitForTimeout(500);

    const nearText = await page.locator('#status-badge').textContent();
    expect(nearText).toContain('Near target');

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });
    await page.waitForTimeout(500);

    const parkedText = await page.locator('#status-badge').textContent();
    expect(parkedText).toContain('Parked');
});

test('parallel parking success shows a positive score', async ({ page }) => {
    await waitForApp(page);

    await page.keyboard.press('r');
    await page.waitForTimeout(800);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await expect(page.locator('#status-badge')).toContainText('Parked', { timeout: 3000 });
    await expect(page.locator('#score-panel')).toBeVisible({ timeout: 3000 });

    const scoreText = await page.locator('#score-panel').textContent();
    const match = scoreText.match(/(\d+)/);
    expect(match).not.toBeNull();
    const score = parseInt(match[1], 10);
    expect(score).toBeGreaterThan(0);
});

test('parking after a collision scores lower than a clean park', async ({ page }) => {
    await waitForApp(page);

    // Cause a collision first, then park cleanly after the collision window clears.
    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(-3.5, 1.0, -5.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });
    await page.waitForTimeout(300);

    await page.keyboard.down('w');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');

    const hadCollision = await page.evaluate(() => window.app.parkingJudge.getTotalCollisions() > 0);
    expect(hadCollision).toBe(true);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await expect(page.locator('#status-badge')).toContainText('Parked', { timeout: 5000 });
    await expect(page.locator('#score-panel')).toBeVisible({ timeout: 5000 });

    const collisionScoreText = await page.locator('#score-panel').textContent();
    const collisionScore = parseInt(collisionScoreText.match(/(\d+)/)[1], 10);

    // Reset and perform a collision-free park.
    await page.keyboard.press('r');
    await page.waitForTimeout(800);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await expect(page.locator('#score-panel')).toBeVisible({ timeout: 3000 });
    const cleanScoreText = await page.locator('#score-panel').textContent();
    const cleanScore = parseInt(cleanScoreText.match(/(\d+)/)[1], 10);

    expect(collisionScore).toBeLessThan(cleanScore);
});

test('tutorial hint progresses through parallel parking phases', async ({ page }) => {
    await waitForApp(page);

    const initialHint = await page.locator('#hint-panel').textContent();
    expect(initialHint.toLowerCase()).toContain('align');

    // Move near the target zone and steer/reverse to trigger a later phase.
    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -2.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });
    await page.waitForTimeout(300);

    await page.keyboard.down('s');
    await page.keyboard.down('d');
    await page.waitForTimeout(1200);
    await page.keyboard.up('s');
    await page.keyboard.up('d');
    await page.waitForTimeout(300);

    const midHint = await page.locator('#hint-panel').textContent();
    expect(midHint.toLowerCase()).not.toContain('align');

    // Teleport into a near-target, straight orientation to trigger straighten/center.
    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -3.8);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });
    await page.waitForTimeout(800);

    const lateHint = await page.locator('#hint-panel').textContent();
    expect(lateHint.toLowerCase()).not.toContain('align');
    expect(lateHint.toLowerCase()).toContain('straighten');
});

test('recording is captured after a successful park', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await waitForParkedState(page);

    const recordingLength = await page.evaluate(() => {
        return window.app.replayRecorder ? window.app.replayRecorder.getRecording().length : 0;
    });
    expect(recordingLength).toBeGreaterThan(0);
});

test('replay button toggles replay mode and hides live car', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await waitForParkedState(page);

    await page.click('#btn-replay');
    await page.waitForTimeout(500);

    const replayState = await page.evaluate(() => {
        return {
            isPlaying: window.app.replayPlayer ? window.app.replayPlayer.isPlaying() : false,
            liveCarVisible: window.app.carModel ? window.app.carModel.getMesh().visible : true,
        };
    });
    expect(replayState.isPlaying).toBe(true);
    expect(replayState.liveCarVisible).toBe(false);
});

test('ghost car is visible and translucent during replay', async ({ page }) => {
    await waitForApp(page);

    await page.evaluate(() => {
        const body = window.app.vehicle.getChassisBody();
        body.position.set(0, 1.0, -4.5);
        body.quaternion.set(0, 0, 0, 1);
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
    });

    await waitForParkedState(page);

    await page.click('#btn-replay');
    await page.waitForTimeout(500);

    const ghostInfo = await page.evaluate(() => {
        const ghost = window.app.ghostCarModel;
        if (!ghost) return null;
        const root = ghost.getMesh();
        const meshes = [];
        root.traverse((obj) => {
            if (obj.isMesh && obj.material) {
                meshes.push({
                    transparent: obj.material.transparent,
                    opacity: obj.material.opacity,
                    emissive: obj.material.emissive ? obj.material.emissive.getHex() : null,
                });
            }
        });
        return {
            visible: root.visible,
            hasChildren: root.children.length > 0,
            meshCount: meshes.length,
            isTranslucent: meshes.some((m) => m.opacity < 1.0 || m.transparent),
            isEmissive: meshes.some((m) => m.emissive !== null && m.emissive !== 0),
        };
    });

    expect(ghostInfo).not.toBeNull();
    expect(ghostInfo.visible).toBe(true);
    expect(ghostInfo.hasChildren).toBe(true);
    expect(ghostInfo.meshCount).toBeGreaterThan(0);
    expect(ghostInfo.isTranslucent).toBe(true);
});

test('HDR environment is set after load', async ({ page }) => {
    await waitForApp(page);

    const envInfo = await page.evaluate(() => {
        const scene = window.app.scene.getScene();
        return {
            environmentSet: scene.environment !== null,
            backgroundIsTexture: scene.background instanceof THREE.Texture,
        };
    });

    expect(envInfo.environmentSet).toBe(true);
    expect(envInfo.backgroundIsTexture).toBe(true);
});

test('headlights exist and are visible', async ({ page }) => {
    await waitForApp(page);

    const lightsInfo = await page.evaluate(() => {
        const carModel = window.app.carModel;
        if (!carModel || !carModel.lightsGroup) return null;

        const spotLights = [];
        carModel.lightsGroup.traverse((obj) => {
            if (obj.isSpotLight) {
                spotLights.push({
                    intensity: obj.intensity,
                    visible: obj.visible,
                    targetInScene: obj.target && obj.target.parent !== null,
                });
            }
        });

        return {
            spotLightCount: spotLights.length,
            allVisible: spotLights.every((l) => l.visible),
            allIntense: spotLights.every((l) => l.intensity > 0),
            targetsValid: spotLights.every((l) => l.targetInScene),
        };
    });

    expect(lightsInfo).not.toBeNull();
    expect(lightsInfo.spotLightCount).toBe(2);
    expect(lightsInfo.allVisible).toBe(true);
    expect(lightsInfo.allIntense).toBe(true);
    expect(lightsInfo.targetsValid).toBe(true);
});

test('taillights glow red at rear', async ({ page }) => {
    await waitForApp(page);

    const tailInfo = await page.evaluate(() => {
        const carModel = window.app.carModel;
        if (!carModel || !carModel.lightsGroup) return null;

        const pointLights = [];
        const redMeshes = [];
        carModel.lightsGroup.traverse((obj) => {
            if (obj.isPointLight) {
                pointLights.push({
                    color: obj.color.getHex(),
                    intensity: obj.intensity,
                    visible: obj.visible,
                    position: obj.position.clone(),
                });
            }
            if (obj.isMesh && obj.material && obj.material.color) {
                redMeshes.push({
                    color: obj.material.color.getHex(),
                    position: obj.position.clone(),
                });
            }
        });

        return {
            pointLightCount: pointLights.length,
            allRed: pointLights.every((l) => l.color === 0xff0000),
            allVisible: pointLights.every((l) => l.visible),
            allAtRear: pointLights.every((l) => l.position.x < -1.5),
            redMeshCount: redMeshes.length,
        };
    });

    expect(tailInfo).not.toBeNull();
    expect(tailInfo.pointLightCount).toBe(2);
    expect(tailInfo.allRed).toBe(true);
    expect(tailInfo.allVisible).toBe(true);
    expect(tailInfo.allAtRear).toBe(true);
    expect(tailInfo.redMeshCount).toBeGreaterThanOrEqual(2);
});

test('effects instance exists', async ({ page }) => {
    await waitForApp(page);

    const effectsInfo = await page.evaluate(() => {
        const effects = window.app.effects;
        return {
            exists: effects !== undefined && effects !== null,
            hasSmokeTexture: effects.smokeTexture instanceof THREE.Texture,
            hasSmokeMaterial: effects.smokeMaterial instanceof THREE.SpriteMaterial,
        };
    });

    expect(effectsInfo.exists).toBe(true);
    expect(effectsInfo.hasSmokeTexture).toBe(true);
    expect(effectsInfo.hasSmokeMaterial).toBe(true);
});

test('skid marks or smoke spawn under hard braking', async ({ page }) => {
    await waitForApp(page);

    // Accelerate to build wheel slip, then brake hard to lock wheels.
    await page.keyboard.down('w');
    await page.waitForTimeout(1500);
    await page.keyboard.up('w');

    await page.keyboard.down('s');
    await page.keyboard.down('a');
    await page.waitForTimeout(2000);
    await page.keyboard.up('s');
    await page.keyboard.up('a');

    const effectsState = await page.evaluate(() => {
        const effects = window.app.effects;
        return {
            skidMarks: effects.skidMarkSegments.length,
            smokeSpritesActive: effects.smokeSprites.filter((s) => s.userData.active).length,
        };
    });

    expect(effectsState.skidMarks + effectsState.smokeSpritesActive).toBeGreaterThan(0);
});

test('post-processing composer is used for rendering', async ({ page }) => {
    await waitForApp(page);

    const renderInfo = await page.evaluate(() => {
        const scene = window.app.scene;
        const rendererSize = scene.renderer.getSize(new THREE.Vector2());
        return {
            hasComposer: scene.composer !== undefined && scene.composer !== null,
            hasBloomPass: scene.bloomPass !== undefined && scene.bloomPass !== null,
            hasRenderPass: scene.composer.passes.some((p) => p.constructor && p.constructor.name === 'RenderPass'),
            hasBloomPassInComposer: scene.composer.passes.some((p) => p.constructor && p.constructor.name === 'UnrealBloomPass'),
            rendererWidth: rendererSize.width,
            rendererHeight: rendererSize.height,
        };
    });

    expect(renderInfo.hasComposer).toBe(true);
    expect(renderInfo.hasBloomPass).toBe(true);
    expect(renderInfo.hasRenderPass).toBe(true);
    expect(renderInfo.hasBloomPassInComposer).toBe(true);
    expect(renderInfo.rendererWidth).toBeGreaterThan(0);
    expect(renderInfo.rendererHeight).toBeGreaterThan(0);
});

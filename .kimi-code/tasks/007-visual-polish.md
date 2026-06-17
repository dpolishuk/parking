# Task 7: Cinematic Visual Polish — HDR, Bloom, Headlights, and Effects

## Goal

Upgrade the simulator's visuals to cinematic quality by adding an HDR environment map for realistic PBR reflections, bloom post-processing for light glow, functional headlights and taillights, and lightweight particle effects for skid marks and tire smoke.

## Effort Estimate

6–8 hours

## Implementation

### 1. HDR environment map

Load an HDR environment map via `RGBELoader` and `PMREMGenerator`:

```js
import { RGBELoader } from 'three/addons/loaders/RGBELoader.js';

const pmremGenerator = new THREE.PMREMGenerator(renderer);
pmremGenerator.compileEquirectangularShader();

new RGBELoader()
    .load('https://cdn.jsdelivr.net/npm/three@0.160.0/examples/textures/equirectangular/royal_esplanade_1k.hdr', (texture) => {
        const envMap = pmremGenerator.fromEquirectangular(texture).texture;
        scene.environment = envMap;
        scene.background = envMap;
        texture.dispose();
        pmremGenerator.dispose();
    });
```

If the CDN URL fails, fallback to a generated cube render target or a dark gradient background.

### 2. Bloom post-processing

Add `EffectComposer`, `RenderPass`, and `UnrealBloomPass`:

```js
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

const composer = new EffectComposer(renderer);
composer.addPass(new RenderPass(scene, camera));
const bloom = new UnrealBloomPass(
    new THREE.Vector2(window.innerWidth, window.innerHeight),
    0.4, 0.2, 0.85
);
composer.addPass(bloom);
```

Render with `composer.render()` instead of `renderer.render(scene, camera)`.

### 3. Headlights and taillights

In `src/scene/CarModel.js`:
- Add emissive headlight mesh planes near the front of the chassis.
- Add `SpotLight` objects for headlight beams (non-shadow-casting for performance).
- Add emissive taillight mesh planes at the rear.
- Add `PointLight` objects for taillight glow.
- Make lights toggleable (on by default).
- Ensure headlight targets move with the car.

### 4. Skid marks

Create `src/scene/Effects.js`:
- Track wheel slip from `vehicle.wheelInfos[i].frictionSlip` and chassis speed.
- When slip exceeds a threshold, spawn a thin dark `PlaneGeometry` segment on the ground at the wheel contact point.
- Fade opacity over 10 seconds and remove from scene.
- Cap total skid-mark segments to ~200.

### 5. Tire smoke

In `src/scene/Effects.js`:
- When wheels slip heavily, spawn `THREE.Sprite` particles with a soft circular smoke texture (procedural canvas texture is fine).
- Pool sprites and recycle them.
- Move sprites upward and fade opacity over 1–2 seconds.

### 6. Dusk atmosphere

- Adjust scene background/fog to a dusk preset.
- Increase directional light intensity and warm tint slightly.
- Add subtle ambient light color tint.

### 7. Update `src/main.js`

- Replace `scene.render()` with `composer.render()` if post-processing is enabled.
- Update `Effects` each frame with `vehicle` and `dt`.

### 8. Performance check

- Verify FPS stays ≥ 60 on a modern laptop.
- If bloom is too expensive, reduce resolution scale or strength.
- If HDR load blocks startup, show loading overlay until ready.

### 9. Playwright tests

- Test 1: Verify `scene.environment` is set after load.
- Test 2: Verify headlights exist and are visible.
- Test 3: Verify no console errors from post-processing.
- Test 4: Optional smoke test for skid-mark generation after hard braking.

## Success Criteria

- [ ] HDR environment map loads and is applied to `scene.environment` and `scene.background`.
- [ ] Car paint shows realistic reflections from the environment.
- [ ] Bloom post-processing is active; headlights/taillights glow.
- [ ] Headlights cast visible beams and move with the car.
- [ ] Taillights glow red at the rear.
- [ ] Skid marks appear when braking/turning hard.
- [ ] Tire smoke sprites appear during wheelspin.
- [ ] FPS remains ≥ 60 on a modern laptop (verify via Playwright `window.requestAnimationFrame` timing or manual check).
- [ ] Playwright tests added for HDR, headlights, and post-processing.
- [ ] All smoke tests pass.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO blocking the render loop on HDR load** (UX: show loading state or fallback).
- ❌ **NO real-time planar reflections** (performance: too expensive for single-file project).
- ❌ **NO unbounded particle systems** (memory: cap sprites/segments).
- ❌ **NO TODO stubs for visual effects** (completeness: core requirement).

## Key Considerations

**Edge Case: HDR CDN unavailable**
- Fallback to dark gradient or generated cube map.
- Mitigation: catch load error and apply fallback.

**Edge Case: Post-processing breaks on resize**
- `EffectComposer` must be resized with renderer.
- Mitigation: call `composer.setSize()` in resize handler.

**Edge Case: Headlight beams clip through ground**
- SpotLight targets should be slightly above ground.
- Mitigation: target position at y ≈ 0.5.

**Edge Case: Effects spawn too aggressively**
- Could clutter scene and hurt performance.
- Mitigation: use slip thresholds and caps.

**Failure Mode: Bloom makes everything too bright**
- Threshold/strength may need tuning.
- Mitigation: expose sensible defaults and verify visually.

## Verification Commands

```bash
python3 -m http.server 8000
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Open `http://localhost:8000`.
2. Confirm car paint reflects environment.
3. Confirm headlight beams and taillight glow.
4. Brake hard and confirm skid marks + smoke.
5. Check FPS stays smooth.

## Notes

- This is the final feature task. After it, all epic success criteria should be met.
- Keep effects lightweight; the project must remain a single-page app with CDN imports.

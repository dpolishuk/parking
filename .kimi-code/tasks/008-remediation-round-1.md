# Task 8: End-of-Epic Remediation — Round 1 Review Fixes

## Goal

Address the critical and important issues identified in the first end-of-epic review round so the project can pass final review and close the epic.

## Effort Estimate

4–6 hours

## Critical Fixes (must do)

### 1. Fix parked-car physics body vertical offset
- **File:** `src/scene/ParkingScene.js`
- **Issue:** `_createParkedCar` passes `position` (y=0) to physics body but places visual mesh at `position.y + dimensions.y / 2`.
- **Fix:** Pass centered position to `createKinematicCarBody`:
  ```js
  const body = createKinematicCarBody(
      this.world,
      { x: position.x, y: position.y + dimensions.y / 2, z: position.z },
      quaternion
  );
  ```

### 2. Fix smoke sprite vertical velocity double-application
- **File:** `src/scene/Effects.js`
- **Issue:** Smoke position is updated by velocity twice.
- **Fix:** Remove the second `sprite.position.y += ...` line.

### 3. Add error handling to App initialization
- **File:** `src/main.js`
- **Issue:** `this.init()` is fire-and-forget.
- **Fix:** Wrap in `.catch()` and log/show error.

### 4. Fix bloom pass resize
- **File:** `src/scene/Scene.js`
- **Issue:** `this.bloomPass.resolution` set directly.
- **Fix:** Use `this.bloomPass.setSize(width, height)`.

### 5. Fix applyClearcoat material clobbering
- **File:** `src/scene/CarModel.js`
- **Issue:** All meshes converted to single MeshPhysicalMaterial; old materials leaked.
- **Fix:** Dispose old materials; only apply clearcoat to body paint meshes (filter by mesh/material name).

## Important Fixes (should do)

### 6. Fix npm test script and package.json
- **File:** `package.json`
- **Issue:** `"test": "echo Error..."` and `"main": "index.js"` missing.
- **Fix:** Set `"test": "playwright test"` and `"main": "src/main.js"`. Add `"start": "python3 -m http.server 8000"`.

### 7. Add README.md
- **File:** `README.md` (new)
- Include: project description, quick start, controls, test command, architecture overview, asset generation note.

### 8. Remove or document dead main.html
- **File:** `main.html`
- **Issue:** Legacy prototype not referenced.
- **Fix:** Delete `main.html` or add a clear header comment explaining it is the legacy prototype.

### 9. Clean Scene.js unused/redundant methods
- **File:** `src/scene/Scene.js`
- **Issue:** `addToScene()`, `logModelLoading()`, `isHDRReady()`, `getDomElement()` are unused.
- **Fix:** Remove them; inline any necessary logic.

### 10. Scale steering rate by timestep
- **File:** `src/physics/Vehicle.js`
- **Issue:** Steering advances by fixed amount per step.
- **Fix:** `const step = STEER_SPEED * (dt / FIXED_DT);` and clamp.

### 11. Fix wheel slip timestep mixing
- **File:** `src/scene/Effects.js`
- **Issue:** `deltaRotation` is per physics step but divided by render `dt`.
- **Fix:** Compute slip using cumulative rotation and elapsed physics time, or pass physics dt to Effects.

### 12. Fix replay stop leaving live car at start
- **File:** `src/main.js`
- **Issue:** Live car not updated during replay.
- **Fix:** On replay stop, reset vehicle to final replay pose or start pose.

### 13. Reduce HUD DOM churn
- **File:** `src/ui/HUD.js`
- **Issue:** className/textContent reassigned every frame.
- **Fix:** Cache last status and only update DOM when changed.

### 14. Stabilize flaky ghost-car replay test
- **File:** `tests/smoke.test.js`
- **Issue:** Timing-sensitive parked assertion.
- **Fix:** Add explicit wait for `Parked` state before replay toggle.

## Success Criteria

- [ ] All critical fixes implemented.
- [ ] `npm test` runs Playwright tests.
- [ ] `README.md` exists with run/test instructions.
- [ ] `main.html` resolved (deleted or documented).
- [ ] All 24 smoke tests pass reliably (rerun full suite 3 times; no flakes).
- [ ] No new console errors.
- [ ] `br close` this task after commit.

## Notes

- Focus on fixes that affect correctness, stability, and epic closure. Do not rewrite the whole architecture.
- After committing, run the full review agent suite again (Round 2).

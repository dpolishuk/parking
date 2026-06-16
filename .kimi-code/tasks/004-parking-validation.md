# Task 4: Implement Parking Validation and Collision Detection

## Goal

Implement real-time parking validation that detects whether the car is correctly parked in the target zone, whether a collision has occurred, and surface this status through a HUD badge. This also records collision events so scoring can penalize them later.

## Effort Estimate

5–7 hours

## Implementation

### 1. Extend `src/game/ParkingJudge.js`

The judge already exists from Task 2 with basic distance/angle helpers. Extend it:

- Constructor takes `parkingScene` (to read `targetZone` and obstacle bodies) and `vehicle`.
- `update(dt)` runs each frame and computes:
  - `distanceToTarget`: horizontal distance from car center to target zone center.
  - `angleError`: absolute yaw difference between car and target zone orientation.
  - `isInTargetZone`: true if the car's bounding box is mostly inside the target zone plane.
  - `isSpeedNearZero`: `vehicle.getCurrentSpeedKmh() < 1`.
  - `collisionDetected`: true if any collision occurred in the last 2 seconds.
  - `isParked`: true if all of the above are satisfied within thresholds.
- Thresholds:
  - Parallel: distance < 1.5 m, angle error < 0.2 rad.
  - Perpendicular: distance < 1.0 m, angle error < 0.2 rad.
- Expose getters: `getStatus()`, `getDistanceToTarget()`, `getAngleError()`, `hasCollision()`, `isParked()`.

### 2. Collision detection

Use Cannon-es collision events on the chassis body:

```js
chassisBody.addEventListener('collide', (e) => {
    const other = e.body;
    if (other === groundBody) return; // ignore ground
    this.recordCollision();
});
```

- `recordCollision()` sets a flag and timestamp.
- After 2 seconds without a new collision, clear the flag.
- Count total collisions during the current attempt.

### 3. Status badge in HUD

Update `index.html` to include a status badge area (top-right) similar to the original `main.html`:

```html
<div id="status-badge" class="...">🚫 Not parked</div>
```

Add `src/ui/HUD.js`:
- `constructor()` caches DOM elements.
- `update(judge)` updates the badge text and color based on judge state:
  - Not near target: red — "🚫 Not parked"
  - Near target: yellow — "⚠️ Near target"
  - Parked: green — "✅ Parked"
  - Collision: dark red — "💥 Collision"
- Update speed display from `vehicle.getCurrentSpeedKmh()`.

### 4. Update `src/main.js`

- Instantiate `ParkingJudge` and `HUD`.
- In the loop, call `judge.update(dt)` and `hud.update(judge)` each frame.
- Pass the current `parkingScene` and `vehicle` to the judge.
- On reset (`R`), tell the judge to clear collision history.

### 5. Add Playwright tests

- Test 1: Drive into target zone in parallel mode, stop, and verify badge shows "Parked".
- Test 2: Drive into a pole and verify `judge.hasCollision()` becomes true.
- Test 3: Verify badge updates through states (Not parked → Near target → Parked).

## Success Criteria

- [ ] `ParkingJudge` computes distance, angle error, and parked state every frame.
- [ ] Badge updates in real time: Not parked / Near target / Parked / Collision.
- [ ] Driving fully into the target zone and stopping shows "✅ Parked".
- [ ] Hitting any obstacle (curb, pole, parked car, wall) marks the attempt with a collision.
- [ ] Pressing `R` clears collision history.
- [ ] Playwright tests added for parking success and collision detection.
- [ ] All smoke tests pass.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO mocked collision detection** (validation: must use Cannon-es collide events).
- ❌ **NO frame-rate-dependent collision timeout** (correctness: use timestamps).
- ❌ **NO direct DOM manipulation inside physics step** (architecture: HUD updates happen in the render/UI layer).
- ❌ **NO TODO stubs for judge logic** (completeness: core requirement).

## Key Considerations

**Edge Case: Car touching target zone edge**
- Should not count as parked if only a corner overlaps.
- Mitigation: use distance and angle thresholds, not just intersection.

**Edge Case: Car parked but still rolling**
- Should not count as parked until speed is near zero.
- Mitigation: require `speed < 1 km/h`.

**Edge Case: Collision while already parked**
- A late collision should override the parked state.
- Mitigation: collision flag takes precedence in status.

**Edge Case: Multiple rapid collisions**
- Should count as one continuous collision event, not dozens.
- Mitigation: 2-second window before clearing.

**Failure Mode: Chassis body collides with ground on spawn**
- The ground collision must be filtered out.
- Mitigation: ignore ground body in collide listener.

## Verification Commands

```bash
python3 -m http.server 8000
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Drive into the green target zone and stop — badge turns green.
2. Drive into a pole — badge shows collision.
3. Press `R` — collision cleared, badge resets.

## Notes

- Do not add scoring, tutorial, or replay in this task.
- Keep the HUD minimal; visual polish is deferred to Task 8.

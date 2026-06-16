# Task 5: Tutorial State Machine and Scoring System

## Goal

Implement a guided step-by-step parking tutorial that advances through phases based on the player's actions, and a scoring system that evaluates each successful parking attempt on accuracy, time, smoothness, and collision-free execution.

## Effort Estimate

7–9 hours

## Implementation

### 1. Extend `src/game/GameState.js`

Create or extend a `GameState` class that owns:
- `mode`: current parking mode.
- `phase`: current tutorial phase.
- `startTime`: timestamp when the attempt began.
- `attemptStats`: collisions, reverse switches, max speed, final distance/angle.
- `score`: computed after successful parking.

Methods:
- `startAttempt(mode)` — reset timer and stats.
- `recordReverseSwitch()` — count backward/forward transitions.
- `recordCollision()` — increment collision count.
- `finishAttempt(judge)` — compute score and show results.
- `getCurrentPhase()` — returns phase object.

### 2. Tutorial state machine

Define phases per mode:

**Parallel:**
1. `align` — align with the reference car.
2. `reverse_turn` — steer fully and reverse until ~45°.
3. `straighten` — straighten wheels and continue reversing.
4. `center` — final centering adjustments.

**Perpendicular:**
1. `align` — position next to the target spot.
2. `forward_turn` — steer fully and pull forward.
3. `center` — straighten and stop centered.

Advance rules:
- Each phase has a `check(judge, vehicleInput)` predicate.
- `align`: car is roughly alongside the target zone.
- `reverse_turn`: throttle < 0 and steering magnitude > threshold.
- `straighten`: car angle relative to target is within range.
- `center`: car is inside target zone and nearly stopped.

Expose `getHint()` returning a phase-specific HTML string.

### 3. Scoring formula

After `isParked` becomes true and no collision in the last 2 seconds:

```
base = 1000
-timePenalty = -(elapsedSeconds * 5)
-distancePenalty = -(distanceToTarget * 100)
-anglePenalty = -(angleError * 200)
-correctionPenalty = -(reverseSwitches * 25)
collisionPenalty = collisions > 0 ? -500 : 0
score = max(0, base + timePenalty + distancePenalty + anglePenalty + correctionPenalty + collisionPenalty)
```

Round to integer. Display score in HUD.

### 4. Update `src/ui/HUD.js`

- Add a hint panel showing the current tutorial phase hint.
- Add a score panel that appears after successful parking.
- Add an attempt timer (optional but helpful).
- Update status badge already implemented in Task 4.

### 5. Update `src/main.js`

- Instantiate `GameState`.
- On mode switch or reset, call `gameState.startAttempt(mode)`.
- Each frame pass judge/vehicle input to `gameState.update(judge, input)`.
- When `judge.isParked()` becomes true, call `gameState.finishAttempt(judge)`.
- Update HUD with hint and score.

### 6. Update `index.html`

Add panels:
- Hint panel below instructions.
- Score panel (hidden until parked).

### 7. Playwright tests

- Test 1: Complete parallel parking and verify a score > 0 appears.
- Test 2: Complete parallel parking with a collision and verify score is lower than collision-free.
- Test 3: Verify hint text changes as tutorial phases advance.

## Success Criteria

- [ ] Tutorial state machine advances through phases for parallel mode.
- [ ] Tutorial state machine advances through phases for perpendicular mode.
- [ ] HUD hint updates with each phase.
- [ ] Score appears after successful parking.
- [ ] Collision-free perfect park scores higher than a messy/collision park.
- [ ] Starting a new attempt (reset or mode switch) clears previous score and timer.
- [ ] Playwright tests added for scoring and hint progression.
- [ ] All smoke tests pass.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO hard-coded hint strings in `main.js`** (maintainability: keep hints in `GameState`).
- ❌ **NO score computed before the car is fully parked** (correctness: wait for judge.isParked).
- ❌ **NO negative scores displayed** (UX: clamp to 0).
- ❌ **NO TODO stubs for scoring logic** (completeness: core requirement).

## Key Considerations

**Edge Case: Car oscillates in phase boundaries**
- Could rapidly flip between phases.
- Mitigation: require a phase condition to be true for 0.5 s before advancing.

**Edge Case: Parking with collision but then waiting 2 s**
- Collision should still penalize the final score.
- Mitigation: store total collision count for the attempt.

**Edge Case: Player resets during scoring display**
- Score panel should hide and timer reset.
- Mitigation: `startAttempt` hides score panel.

**Failure Mode: Hint gets stuck on wrong phase**
- If advance rules are too strict, player gets no guidance.
- Mitigation: keep thresholds generous; hints are guidance, not gating.

## Verification Commands

```bash
python3 -m http.server 8000
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Drive through parallel parking steps; hint updates at each phase.
2. Finish parked; score appears.
3. Hit a pole then park; score is lower.
4. Switch modes; score panel hides and tutorial resets.

## Notes

- Do not add replay or visual effects in this task.
- Scoring formula can be tuned later; focus on wiring it end-to-end.

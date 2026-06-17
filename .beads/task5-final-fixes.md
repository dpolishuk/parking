# Task 5: Fix SVG wheel rotation signs and README file tree

## Goal
Address the two remaining gaps from the autonomous reviewer so the epic can be approved.

## Effort Estimate
1-2 hours

## Required Changes

1. **Fix SVG wheel marker rotation signs in `src/lessons/diagramRenderer.js`**
   - In `renderWheelMarkers`, the marker group transform should rotate by `-(pose.yaw + steering[key])` for front wheels and `-pose.yaw` for rear wheels, because SVG `rotate()` is clockwise-positive while world yaw is counter-clockwise-positive.

2. **Fix cartoon front wheel rotation signs in `src/lessons/diagramAnimator.js`**
   - In `updateFrontWheels`, inside the already-yaw-rotated car group, a left turn (positive Ackermann angle) must rotate the wheel counter-clockwise in SVG. Use `leftAngle = -steering.fl * 180 / Math.PI` and `rightAngle = -steering.fr * 180 / Math.PI`.

3. **Update README.md project structure tree**
   - Add the new files: `src/vehicleConfig.js`, `src/lessons/ackermannTracks.js`, `src/lessons/TireTrailManager.js`.
   - Add the new test files: `tests/ackermannTracks.test.js`, `tests/kinematicPath.test.js`, `tests/tireTrail.test.js`, `tests/smoke.test.js`.

4. **Run tests**
   - Ensure `npm test` still passes after the sign changes.

## Success Criteria
- [ ] Wheel markers and cartoon front wheels turn in the correct direction for curved segments.
- [ ] README file tree lists all new source and test files.
- [ ] `npm test` passes.

## Anti-Patterns (FORBIDDEN)
- ❌ NO leaving rotation sign inconsistency between static markers and animated wheels.
- ❌ NO updating tests to hide the sign bug.

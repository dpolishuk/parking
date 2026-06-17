# Task 6: Fix reverse-segment steering sign in SVG diagram

## Goal
Make the cartoon car's front wheels steer into the turn even during reverse segments.

## Effort Estimate
1-2 hours

## Background
`computeAckermannSteering` computes steering angles assuming forward motion. During reverse segments the yaw-change sign is opposite to the actual turn direction, so the front wheels currently steer away from the turn. The fix is to detect reverse segments and negate the curvature passed to `computeAckermannSteering` for those segments.

## Required Changes

1. **Export reverse detection from `src/lessons/kinematicPath.js`**
   - Export the existing `isReverseSegment(startPose, targetPose)` function.

2. **Update `src/lessons/diagramRenderer.js`**
   - In `renderWheelMarkers`, for each phase pose determine whether the segment before/after it is reverse. Use `isReverseSegment` on the surrounding phase poses (fallback to the single adjacent segment if at an endpoint).
   - Pass a sign-corrected curvature to `computeAckermannSteering`: if the segment is reverse, use `-curvature`.

3. **Update `src/lessons/diagramAnimator.js`**
   - In `animateToPhase` and `tick`, after computing the path, call `isReverseSegment(startPose, targetPose)` to get `isReverse`.
   - Before computing curvature for `updateFrontWheels`, negate it if the segment is reverse.

4. **Add a test**
   - In `tests/lessons.test.js`, add a test that selects a lesson with a reverse segment (e.g., parallel) and asserts that front wheel marker rotations point into the turn (left-turn markers have negative average rotation, right-turn positive, relative to the car body). Keep it simple and deterministic.

5. **Run tests**
   - Ensure `npm test` passes.

## Success Criteria
- [ ] `isReverseSegment` is exported from `kinematicPath.js`.
- [ ] Front wheel markers steer into the turn on reverse segments.
- [ ] Animated cartoon front wheels steer correctly on reverse segments.
- [ ] New regression test passes and `npm test` is green.

## Anti-Patterns (FORBIDDEN)
- ❌ NO duplicating the reverse-detection logic in multiple files.
- ❌ NO silently inverting all curvatures regardless of direction.

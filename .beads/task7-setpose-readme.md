# Task 7: Fix setPose reverse steering sign and README file tree

## Goal
Address the two tiny remaining gaps from the autonomous reviewer.

## Effort Estimate
30-60 minutes

## Required Changes

1. **Update README.md project structure tree**
   - Add `├── kinematicPath.js` under the `src/lessons/` section.

2. **Fix `src/lessons/diagramAnimator.js` `setPose()` reverse steering sign**
   - Import `computeKinematicPath` and `isReverseSegment` from `./kinematicPath.js`.
   - In `setPose(index, animate)`:
     - If `safeIndex > 0`, compute the incoming segment path with `computeKinematicPath(phases[safeIndex - 1].carPose, phases[safeIndex].carPose, 24)`.
     - Determine `isReverse` with `isReverseSegment(phases[safeIndex - 1].carPose, phases[safeIndex].carPose)`.
     - Sample the path at `t = 1` to get the pose and compute curvature with `computePathCurvature(path, 1)`.
     - Pass `isReverse ? -curvature : curvature` to `updateCarTransform`.
     - If `safeIndex === 0`, pass curvature `0`.
   - Remove or deprecate the existing `computePhaseCurvature` usage in `setPose` if it is no longer used elsewhere.

3. **Run tests**
   - Ensure `npm test` passes.

## Success Criteria
- [ ] README file tree lists `src/lessons/kinematicPath.js`.
- [ ] `setPose()` applies reverse-segment sign to front-wheel steering.
- [ ] `npm test` passes.

## Anti-Patterns (FORBIDDEN)
- ❌ NO leaving `setPose()` with inconsistent steering sign behavior vs animation.

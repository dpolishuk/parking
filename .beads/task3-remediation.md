# Task 3: Address review feedback — shared constants, front-wheel rotation, docs, tests

## Goal
Fix the issues raised by the end-of-epic review round so the parking-vu5 epic can be approved.

## Effort Estimate
6-10 hours

## Required Changes

### Code quality / architecture
1. **Share wheelbase/track constants**
   - Create `src/vehicleConfig.js` exporting `WHEELBASE = 2.8` and `TRACK_WIDTH = 1.6`.
   - Import these in `src/physics/Vehicle.js` (replace local `wheelBase`/`trackWidth` literals) and `src/lessons/ackermannTracks.js`.

2. **Remove dead code in `src/lessons/ackermannTracks.js`**
   - Delete unused `LOCAL_WHEEL_OFFSETS`, `HALF_WHEELBASE`, `HALF_TRACK` constants.
   - Keep `computeAckermannSteering` (it will be used for rotating SVG front wheels).

3. **Reuse geometry in `src/lessons/diagramRenderer.js`**
   - Refactor `renderWheelMarkers()` to call `computeWheelPositions(pose)` instead of re-implementing rotation math.
   - Extract a `computeLessonPoses(lesson)` helper that concatenates kinematic path segments, and use it in both `renderPath()` and `renderWheelTracks()`.
   - Use distinct `data-testid` values for front and rear track groups (e.g., `wheel-track-group-front`, `wheel-track-group-rear`) or remove the groups if unused.

4. **Rotate SVG front wheels realistically**
   - In `diagramRenderer.js`, when rendering wheel markers at phase poses, compute path curvature at that pose and use `computeAckermannSteering()` to set the front wheels' rotation.
   - During animation (`diagramAnimator.js`), optionally update front-wheel rotation based on instantaneous curvature. At minimum, phase-pose markers must show steering.

5. **Reset keyboard input on practice reset**
   - In `src/lessons/PracticeScene.js` `reset()`, clear any held keys in the keyboard input state so the car does not immediately re-accelerate and repopulate trails.

### Documentation
6. **Update README**
   - Add a short section describing the new wheel-trajectory visualization in both the cartoon SVG diagram and the 3D practice scene.
7. **JSDoc**
   - Add JSDoc/units to `WHEELBASE` and `TRACK_WIDTH` exported constants.
   - Add JSDoc to exported `normalizeYaw`/`yawDifference` helpers in `kinematicPath.js` if time permits.

### Tests
8. **Strengthen geometry tests**
   - In `tests/ackermannTracks.test.js`, change the wheel-tracks test to assert exact coordinates for each wheel after a known pose sequence.
   - Add a reverse-segment test: compute wheel tracks for the parallel lesson's first transition and assert the track tangent direction is consistent with reverse motion.
9. **Strengthen rendering tests**
   - In `tests/lessons.test.js`, parse the SVG `points` attribute of one wheel track and assert it is non-empty and within viewBox.
   - For tire-trail tests, assert all four wheel counts grow while driving and that points are finite.
10. **TireTrailManager corner cases**
   - Add unit tests (via test API or new test file) for buffer truncation, clear, dispose, and empty input handling.

## Success Criteria
- [ ] `src/vehicleConfig.js` exists and is imported by both `Vehicle.js` and `ackermannTracks.js`.
- [ ] SVG front-wheel markers rotate according to Ackermann steering at phase poses.
- [ ] `PracticeScene.reset()` clears keyboard input state.
- [ ] README documents wheel trajectories.
- [ ] No dead constants remain in `ackermannTracks.js`.
- [ ] New tests verify exact wheel-track coordinates, reverse-segment behavior, and all four tire trails.
- [ ] `npm test` passes with no new console errors.

## Anti-Patterns (FORBIDDEN)
- ❌ NO duplicating wheelbase/track constants.
- ❌ NO tautological tests (only shape/type assertions).
- ❌ NO leaving debug `console.log` calls untouched.

# Task 1: Create Ackermann geometry module and SVG wheel tracks

## Goal
Create the pure-geometry `src/lessons/ackermannTracks.js` module and wire it into `DiagramRenderer` so the SVG cartoon diagram shows four tire-track polylines plus wheel markers.

## Effort Estimate
4-6 hours

## Implementation
1. Study existing code:
   - `src/lessons/kinematicPath.js` for pose sequence format.
   - `src/lessons/diagramRenderer.js:87-108` for polyline rendering.
   - `src/physics/Vehicle.js:79-80` for wheelbase/track constants.

2. Create `src/lessons/ackermannTracks.js`:
   - Export `WHEELBASE = 2.8` and `TRACK_WIDTH = 1.6`.
   - Export `computeWheelPositions(pose, wheelbase, trackWidth)` returning `{fl, fr, rl, rr}` in world coordinates.
   - Export `computeWheelTracks(poses, wheelbase, trackWidth)` returning arrays of points per wheel.
   - Export `computeAckermannSteering(curvature, wheelbase, trackWidth)` returning `{fl, fr}` steering angles.

3. Update `src/lessons/diagramRenderer.js`:
   - Import functions from `ackermannTracks.js`.
   - After rendering the centerline, generate and append four `<polyline>` elements for the wheel tracks.
   - Render small wheel markers (circles or rectangles) at phase poses or along the path.

4. Write tests:
   - `tests/ackermannTracks.test.js`:
     - For pose `{x:0, z:0, yaw:0}` with default wheelbase/track, assert `rl = {x:-0.8, z:-1.4}`, `rr = {x:0.8, z:-1.4}`, `fl = {x:-0.8, z:1.4}`, `fr = {x:0.8, z:1.4}` (assuming local +x forward, +z left).
     - For curvature `1/5` and default geometry, assert `Math.abs(1/Math.tan(inner) - 1/Math.tan(outer))` is close to `TRACK_WIDTH / WHEELBASE`.
     - For a straight-line pose sequence, assert front and rear tracks are parallel and separated by wheelbase.
   - Add a rendering test in `tests/lessons.test.js`: after selecting a lesson, assert `document.querySelectorAll('[data-testid="wheel-track"]').length === 4`.

## Success Criteria
- [ ] `computeWheelPositions({x:0,z:0,yaw:0}, 2.8, 1.6)` returns `rl=(-0.8,-1.4)`, `rr=(0.8,-1.4)`, `fl=(-0.8,1.4)`, `fr=(0.8,1.4)` (±0.001).
- [ ] `computeAckermannSteering(1/5, 2.8, 1.6)` returns inner/outer angles satisfying the Ackermann identity `|cot(inner) - cot(outer)| ≈ 1.6/2.8`.
- [ ] `computeWheelTracks` returns four non-empty arrays of points for any multi-pose path.
- [ ] SVG diagram contains exactly four `[data-testid="wheel-track"]` polylines after selecting any lesson.
- [ ] `npm test` passes with no new console errors.

## Anti-Patterns (FORBIDDEN)
- ❌ NO external dependencies for Ackermann math (keep no-build ES-module setup).
- ❌ NO hardcoded magic numbers outside `ackermannTracks.js` constants.
- ❌ NO tautological tests (e.g., only checking that the function returns an object).
- ❌ NO ignoring reverse segments (wheel offsets must use body heading, not motion direction).

## Key Considerations (ADDED BY SRE REVIEW)

**Coordinate convention mismatch**
- The physics vehicle uses chassis-local `+x` forward, `+z` left (`src/physics/Vehicle.js:83-104`).
- The SVG cartoon uses world `(x, z)` and `poseToSvgTransform` negates yaw and flips `z` to SVG Y.
- The geometry module must operate in world `(x, z)` with `+x` forward/right and `+z` down/left as already used by `kinematicPath.js`. Document the convention in a module-level comment so callers don't silently flip left/right.

**Zero and near-zero curvature**
- `computeAckermannSteering(0, ...)` must return `{fl:0, fr:0}` without division-by-zero.
- For very small curvature (`|κ| < 1e-6`), treat as straight.

**Short pose sequences**
- `computeWheelTracks` must handle two poses (start + end) safely and still emit one point per wheel.
- Guard against empty `poses` by returning empty arrays, not throwing.

**Reverse segments**
- `kinematicPath.js` already emits body heading in `pose.yaw` and may choose reverse motion internally.
- Wheel offsets depend only on body heading, so reverse is handled automatically. Do NOT add `Math.PI` to yaw for wheel offsets.

**SVG rendering order**
- Wheel tracks should render before the animated cartoon car so the car appears to roll on top of its tracks, but after the road surface and centerline.

**Reference implementation**
- Study `src/lessons/kinematicPath.js` for pose format and `src/lessons/diagramRenderer.js:87-108` for polyline creation.

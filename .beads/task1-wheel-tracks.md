# Task 1: Create Ackermann geometry module and SVG wheel tracks

## Goal
Create the pure-geometry `src/lessons/ackermannTracks.js` module and wire it into `DiagramRenderer` so the SVG cartoon diagram shows four tire-track polylines plus wheel markers.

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
   - `tests/ackermannTracks.test.js`: verify wheel positions form a rectangle of correct size, verify Ackermann angles satisfy turning-center geometry, verify tracks are produced for straight and curved paths.
   - Add a rendering test in `tests/lessons.test.js`: after selecting a lesson, assert there are four wheel-track polylines.

## Success Criteria
- [ ] `computeWheelPositions` returns correct four wheel centers for a sample pose.
- [ ] `computeAckermannSteering` returns inner/outer angles consistent with Ackermann geometry.
- [ ] SVG diagram contains four `<polyline>` wheel tracks.
- [ ] New and existing tests pass.

## Epic

Closes parking-vu5: Add Ackermann wheel trajectories to cartoon and practice parking viewers

## Summary

- Adds `src/vehicleConfig.js` as the single source of truth for `WHEELBASE` (2.8 m) and `TRACK_WIDTH` (1.6 m), shared by both the SVG diagram and the Cannon-es physics vehicle.
- Introduces `src/lessons/ackermannTracks.js` with pure-geometry functions for wheel positions, Ackermann steering angles, and wheel-track generation.
- Renders Ackermann-correct tire tracks (orange front, cyan rear) and steered wheel markers in the SVG lesson diagram.
- Animates the cartoon car’s front wheels based on instantaneous path curvature, including correct sign handling for reverse segments.
- Adds `src/lessons/TireTrailManager.js` and wires it into `PracticeScene` so the driven 3D car leaves persistent tire trails on all four wheels.
- Updates `README.md` with the new files and architecture notes.

## Tasks Completed

- parking-vu5.1: Create Ackermann geometry module and SVG wheel tracks
- parking-vu5.2: Add persistent tire trails to 3D practice scene
- parking-vu5.4: Address review feedback — shared constants, front-wheel rotation, docs, tests
- parking-vu5.5: Fix SVG wheel rotation signs and README file tree
- parking-vu5.6: Fix reverse-segment steering sign in SVG diagram
- parking-vu5.7: Fix setPose reverse steering sign and README file tree

## Test Plan

- [x] `npm test` — 38 Playwright tests pass
- [x] New geometry tests verify wheel positions, Ackermann cotangent rule, exact wheel-track coordinates, and reverse-segment behavior
- [x] New rendering tests verify SVG wheel tracks, rotated front wheel markers, 3D tire trails on all four wheels, and trail clearing on reset
- [x] No new runtime dependencies

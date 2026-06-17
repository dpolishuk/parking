# Epic: Add Ackermann wheel trajectories to cartoon and practice parking viewers

## Requirements (IMMUTABLE)
- Compute four wheel contact-point tracks from the existing kinematic path using Ackermann geometry (wheelbase 2.8 m, track width 1.6 m).
- Render tire tracks and wheel markers in the SVG lesson diagram.
- Render tire trails and wheel markers in the 3D practice scene.
- Derive front-wheel steering angles from path curvature so the steered wheels look correct.
- Use the same wheelbase/track constants in both SVG and 3D.
- Handle reverse segments correctly (rear-axle-centered motion).

## Success Criteria
- [ ] `src/lessons/ackermannTracks.js` exists with `computeWheelTracks`, `computeWheelPositions`, and `computeAckermannSteering`.
- [ ] SVG diagram shows four distinct tire-track polylines behind the animated car.
- [ ] SVG diagram shows wheel position markers aligned with the car's wheels at each phase.
- [ ] 3D practice scene leaves persistent tire trails on the ground as the user drives.
- [ ] Full test suite passes with new tests verifying track geometry and rendering.
- [ ] No new runtime dependencies.

## Anti-Patterns (FORBIDDEN)
- ❌ NO stylized arcs unrelated to wheel geometry (must derive from Ackermann model).
- ❌ NO SVG/3D wheelbase mismatch (use physics constants for both).
- ❌ NO ignoring reverse motion (tracks must follow rear-axle-centered reverse arcs).
- ❌ NO external libraries for Ackermann math (keep no-build ES-module setup).

## Approach
Add a small dependency-free ES module that computes wheel positions and Ackermann steering from a sequence of vehicle poses. Wire it into `DiagramRenderer` to draw SVG polylines and wheel markers, and into `PracticeScene` to sample wheel world transforms each frame and update `THREE.Line` trail geometry.

## Architecture
- `src/lessons/ackermannTracks.js` — pure geometry functions.
- `src/lessons/diagramRenderer.js` — calls track module and renders SVG tracks/markers.
- `src/lessons/PracticeScene.js` — owns a trail manager that records wheel positions.
- `tests/ackermannTracks.test.js` / `tests/lessons.test.js` — geometry and rendering tests.

## Design Rationale
### Problem
The current cartoon diagram only shows a vehicle centerline; it does not demonstrate that the maneuver is physically possible for a real car, and the 3D practice scene shows no wheel trails.

### Research Findings
- `src/physics/Vehicle.js:79-80` — wheelbase 2.8, track width 1.6.
- `src/lessons/diagramRenderer.js:87-108` — existing SVG polyline pattern.
- `src/lessons/PracticeScene.js:185-191` — wheel world transforms available each frame.
- Ackermann formulas from kinematic bicycle model: `R = L / tan(delta)`, wheel offsets from rear-axle center.

### Approaches Considered
#### 1. Ackermann-enhanced pose paths ✓
Keep the existing `computeKinematicPath` generator, compute wheel offsets and steering from curvature. Minimal change, testable, realistic.

#### 2. Kinematic bicycle simulation ❌
Simulate the bicycle model from phase to phase. Rejected because convergence is not guaranteed for the existing arbitrary poses and would require a controller.

#### 3. Precomputed arc primitives ❌
Replace interpolation with circular/straight Dubins segments. Rejected as too complex and likely to conflict with current captions/poses.

### Scope Boundaries
**In scope:** SVG wheel tracks/markers, 3D tire trails/markers, geometry module, tests.
**Out of scope:** full vehicle dynamics, tire smoke/PBR, other pages.

### Open Questions
- Trail persistence on phase/mode switch?
- 3D trail buffer max length?
- SVG marker density and colors?

## Design Discovery
### Key Decisions Made
| Question | User Answer | Implication |
| --- | --- | --- |
| Visualization style | Both tracks and wheel markers | Render polylines plus visible wheel points |
| Physics fidelity | Ackermann kinematic model | Use wheelbase/track, derive steering from curvature |
| Scope | Both SVG diagram and 3D practice scene | Build module reused by both renderers |
| Approach | Ackermann-enhanced pose paths | Keep existing path generator, add wheel geometry |

### Research Deep-Dives
- Codebase investigation found SVG wheel offsets in `diagramRenderer.js:173-178` and physics constants in `Vehicle.js:79-80`.
- Ackermann geometry references: kinematic bicycle model, cotangent rule for inner/outer steering angles.

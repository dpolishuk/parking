# Epic: Cinematic Parking Simulator with Real Vehicle Physics

## Requirements (IMMUTABLE)

1. The simulator uses a real physics engine (Cannon-es) with a `RaycastVehicle` for authentic car dynamics, including mass, suspension, tire friction, engine force, braking, and collision response.
2. The project is organized as modular ES modules (not a single HTML file) to support physics, rendering, game state, and UI separation.
3. Cars are realistic-looking generic GLTF models with configurable PBR paint, clearcoat, and lighting.
4. The environment is a modern urban parking lot at dusk with asphalt, curbs, painted lines, lamp posts, parked cars, and building backdrop.
5. Two parking modes are supported: parallel and perpendicular, each with validated target zones, obstacles, and reset positions.
6. Real-time coaching overlays are provided: predicted trajectory, ghost ideal position, proximity sensors, steering wheel visual, and telemetry HUD.
7. A guided step-by-step tutorial state machine leads the player through each parking maneuver with phase-aware hints.
8. A scoring system evaluates successful parking based on time, centering, angle error, corrections, and collision-free execution.
9. A replay system records the parking attempt and plays it back from a cinematic camera.
10. Visual quality includes HDR environment lighting, PBR clearcoat paint, shadows, bloom, headlights/taillights, skid marks, and tire smoke.

## Success Criteria (MUST ALL BE TRUE)

- [ ] Cannon-es physics world initializes and runs at a stable fixed timestep.
- [ ] `RaycastVehicle` accelerates, brakes, steers, and collides with obstacles realistically.
- [ ] GLTF car model syncs position, rotation, and wheel transforms from physics every frame.
- [ ] Parallel and perpendicular parking scenes build matching physics and visual objects.
- [ ] Parking validation correctly detects success/failure/collision states.
- [ ] Tutorial state machine advances through phases based on player actions.
- [ ] Scoring computes and displays a final score after a successful park.
- [ ] Replay records and plays back the last attempt.
- [ ] HDR environment + bloom + PBR paint + headlights are active and performant at 60 FPS on a modern laptop.
- [ ] All code is organized in `src/` modules with a clear import structure.
- [ ] No build errors; project runs with a local static server or Vite.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO manual position integration for the player car** (physics: Cannon-es must own the chassis transform).
- ❌ **NO collision-less obstacles** (validation: every curb, pole, wall, and parked car must have a physics body).
- ❌ **NO mocked or faked vehicle dynamics** (validation: speed/steering must come from the physics engine, not direct DOM display values).
- ❌ **NO real-world licensed car models** (legal/licensing: use generic procedural or self-made GLTF models only).
- ❌ **NO single-file HTML architecture** (architecture: modular ES modules are required for maintainability).
- ❌ **NO TODO stubs for core physics, collision, or scoring logic** (completeness: these are epic requirements).
- ❌ **NO frame-rate-dependent physics updates** (correctness: use fixed timestep with interpolation).
- ❌ **NO direct DOM manipulation inside the physics step** (architecture: keep simulation, rendering, and UI separate).

## Approach

Use **Cannon-es** as the physics backend with its built-in `RaycastVehicle` class to drive a realistic, four-wheeled car. Load realistic-looking generic GLTF car models into a Three.js scene and sync their transforms from the physics world every frame. Build parking environments from matching visual meshes and physics bodies. Implement a game-state layer that drives a tutorial state machine, parking validation, scoring, and replay recording. Render with cinematic lighting, HDR reflections, PBR clearcoat materials, bloom, and lightweight particle effects.

## Architecture

```
index.html                 # Canvas + HUD markup
src/
  main.js                  # Bootstrap, game loop, resize
  physics/
    World.js               # Cannon-es world, materials, ground
    Vehicle.js             # RaycastVehicle setup, tuning, input handling
    Obstacles.js           # Static and kinematic obstacle bodies
  scene/
    Scene.js               # Three.js scene, lights, environment, parking layout
    CarModel.js            # GLTF loading and transform sync
    Effects.js             # Skid marks, tire smoke, headlights
  game/
    GameState.js           # Tutorial state machine, scoring, replay
  ui/
    HUD.js                 # Telemetry, hints, status, menus
assets/
  models/                  # Generic GLTF cars and wheels
  env/                     # HDR environment map
```

## Design Rationale

### Problem

The existing `main.html` prototype uses direct scalar-speed integration and cosmetic wheels. It cannot drift, skid, collide realistically, or teach nuanced parking feel. The goal is to transform it into a credible vehicle simulator and learning tool.

### Research Findings

**Codebase:**
- `main.html:127-130` — Three.js r136 loaded via Skypack; current project is single-file.
- `main.html:153-158` — Physics state is module-level globals with an unused `velocity` vector.
- `main.html:441-520` — Car is a `THREE.Group` of primitives with visual-only wheel steering.
- `main.html:554-621` — `updatePhysics()` integrates position directly from scalar `speed`, has no lateral velocity or collision response.
- `main.html:752-783` — Parking status uses Euclidean distance and yaw angle only.
- `main.html:785-812` — Hints are hard-coded heuristics tied to fixed reset positions.

**External:**
- Cannon-es `RaycastVehicle` provides realistic suspension, tire friction, and engine/brake forces without requiring a full custom tire model.
- `MeshPhysicalMaterial` with `clearcoat` is the standard Three.js approach for car paint.
- `PMREMGenerator` + HDR environment map gives realistic PBR reflections in a single file.
- `EffectComposer` + `UnrealBloomPass` is available via Three.js examples CDN.
- State-based replay at fixed timestep is the most robust pattern for vanilla JS driving games.
- Open-source references: Three.js City, RaceTrack, SBCode Cannon.js vehicle tutorial.

### Approaches Considered

#### 1. Cannon-es RaycastVehicle + Modular ES Modules ✓

**What it is:** Use Cannon-es for physics, Three.js for rendering, GLTF for car models, and split code into ES modules.

**Investigation:**
- Reviewed Cannon-es RaycastVehicle API and examples.
- Confirmed GLTFLoader and post-processing modules work via `cdn.jsdelivr.net` importmap.
- Verified current `main.html` structure is simple enough to refactor into modules.

**Pros:**
- Realistic vehicle dynamics out of the box.
- Modular code is maintainable as scope grows.
- No external physics engine WASM complexity.
- Generic GLTF models avoid licensing issues.

**Cons:**
- Requires a local dev server for ES modules.
- More files than the original single HTML.

**Chosen because:** It directly satisfies the "real physics" and "real cars" requirements while keeping the project feasible and self-contained.

#### 2. Custom Bicycle-Model Physics in a Single HTML File ❌

**What it is:** Implement Ackermann steering, slip curves, weight transfer, and collision response manually in one HTML file, keeping the current architecture.

**Why we looked at this:** The original project is already a single file; it seemed like the minimal-change path.

**Investigation:**
- Estimated ~300–400 lines for a decent dynamic bicycle model plus ~80 lines for SAT collision.
- Identified that current `updatePhysics()` would need complete replacement.
- Realized adding GLTF loading, post-processing, replay, and scoring would make the file unwieldy.

**Pros:**
- No external physics engine dependency.
- Stays closer to the original single-file design.

**Cons:**
- Writing tire/suspension physics from scratch is error-prone.
- Single file becomes unmaintainable with all requested features.
- Less realistic than a dedicated vehicle solver.

**⚠️ REJECTED BECAUSE:** The user explicitly wants "real physics," and a hand-rolled model in one file is both riskier and harder to maintain than using Cannon-es. Also conflicts with the scoring/replay/modular needs.

**🚫 DO NOT REVISIT UNLESS:** The project must be distributable as a single offline HTML file with no external dependencies.

#### 3. Ammo.js / Bullet Full Multi-Body Sim ❌

**What it is:** Use Ammo.js (Bullet Physics compiled to WASM) for the most realistic rigid-body and vehicle simulation.

**Why we looked at this:** It is the most "full sim" option available in the browser.

**Investigation:**
- Ammo.js is mature but heavy (~2 MB WASM).
- Vehicle setup is more verbose than Cannon-es RaycastVehicle.
- Fewer modern examples integrate Ammo.js with recent Three.js versions.

**Pros:**
- Extremely capable physics.
- Supports advanced features like soft-body tires if ever needed.

**Cons:**
- Much heavier dependency and integration complexity.
- Overkill for a parking trainer; no need for soft-body or advanced constraints.
- Slower iteration during development.

**⚠️ REJECTED BECAUSE:** Cannon-es is sufficient for realistic parking dynamics and is far lighter and faster to develop with.

**🚫 DO NOT REVISIT UNLESS:** We later need features Cannon-es cannot support (e.g., articulated vehicles, advanced constraints).

### Scope Boundaries

**In scope:**
- Cannon-es physics integration.
- One playable generic car model (sedan) with GLTF loading.
- Parallel and perpendicular parking modes.
- Urban parking lot environment.
- Tutorial, coaching overlays, scoring, and replay.
- Cinematic lighting, PBR paint, bloom, headlights, skid marks, tire smoke.

**Out of scope (deferred/never):**
- Multiple selectable cars in v1 (deferred: tuning profile for one car first; more cars later).
- Multiplayer or networked play (never in this epic).
- Real-world licensed vehicles or tracks (never).
- Advanced weather effects like rain/snow (deferred).
- AI autopilot parking (deferred).

### Open Questions

- Which GLTF car asset source will we use — build procedurally in Three.js, find a CC0 model, or create a simple custom model in Blender?
- Will we use Vite or a simple static server for local development?
- Should replay auto-play after success or require a button press?
- What is the exact scoring formula weighting for time vs. accuracy vs. smoothness?

## Design Discovery (Reference Context)

> This section preserves detailed context from brainstorming for use during task creation.

### Key Decisions Made

| Question | User Answer | Implication |
|----------|-------------|-------------|
| Physics fidelity? | Full driving sim | Use Cannon-es RaycastVehicle, not arcade physics |
| Car models? | Realistic-looking generic cars | Use generic GLTF models, avoid licensed brands |
| Project structure? | Modular ES modules | Split into src/ modules, use importmap |
| Helpful features? | Tutorial, coaching overlay, scoring/replay | All three must be implemented |
| Visual style? | Cinematic lighting, urban env, polished HUD, particles | Implement HDR, PBR, bloom, effects |
| Collision behavior? | Realistic collision response | Every obstacle needs a physics body |
| Physics engine? | Cannon-es (Option A) | Use RaycastVehicle, not Ammo.js/Rapier |

### Research Deep-Dives

#### Vehicle Physics Model Selection
**Question explored:** What subset of vehicle physics is feasible for a browser parking sim?
**Sources consulted:**
- Cannon-es RaycastVehicle examples
- Quaxio interactive Ackermann demo
- Three.js vehicle physics discourse threads

**Findings:**
- A full Pacejka model is overkill for a single-file/self-contained project.
- Cannon-es RaycastVehicle already models suspension, tire friction, engine, and brakes.
- Ackermann can be visual-only; physics turning comes from the raycast wheel model.

**Conclusion:** Use Cannon-es RaycastVehicle as the physics foundation.

#### Rendering & Visual Fidelity
**Question explored:** How realistic can car paint and lighting be in Three.js without a build step?
**Sources consulted:**
- Three.js `webgl_materials_physical_clearcoat` example
- Three.js `webgl_postprocessing_unreal_bloom` example
- Poly Haven HDR environment documentation

**Findings:**
- `MeshPhysicalMaterial` + `PMREMGenerator` + HDR = convincing car paint.
- Bloom pass is a one-line addition via `EffectComposer`.
- Headlights can use `SpotLight` + emissive mesh + bloom.

**Conclusion:** Target cinematic PBR visuals with standard Three.js examples modules.

### Dead-End Paths

#### Single-File HTML Architecture
**Why explored:** The existing `main.html` is already a single file.
**Investigation:**
- Estimated adding physics, GLTF loading, post-processing, and game state to one file.
- Determined the file would exceed maintainability limits and make debugging hard.

**Why abandoned:** User accepted modular ES modules after approach discussion; full driving sim + all features is not maintainable in one file.

#### Ammo.js Full Bullet Integration
**Why explored:** User initially said "full driving sim."
**Investigation:**
- Reviewed Ammo.js WASM size and vehicle setup complexity.
- Compared with Cannon-es RaycastVehicle simplicity.

**Why abandoned:** Cannon-es provides sufficient realism for parking with far less integration overhead and no WASM dependency.

### Open Concerns Raised

- "Will the project stay easy to run?" → Use a static server or Vite; final deliverable includes clear run instructions.
- "Can it still look beautiful without real car models?" → Yes, generic GLTF models with PBR clearcoat and HDR lighting can look very realistic.

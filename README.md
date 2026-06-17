# Cinematic Parking Simulator

A browser-based parking simulator built with **Three.js** and **Cannon-es** that features real vehicle physics, parallel and perpendicular parking modes, replay playback, PBR car materials, and dynamic HUD feedback.

## Quick Start

1. Start the local static server:

   ```bash
   npm start
   # or manually
   python3 -m http.server 8000
   ```

2. Open [http://localhost:8000/](http://localhost:8000/) in a Chromium-based browser.

The simulator loads the procedural GLB car model (`assets/models/car_sedan.glb`), sets up the active parking scene, and starts the physics loop.

## Controls

| Key | Action |
|-----|--------|
| `W` / `↑` | Throttle / drive forward |
| `S` / `↓` | Brake / reverse |
| `A` / `←` | Steer left |
| `D` / `→` | Steer right |
| `R` | Reset vehicle to the current mode start position |

UI buttons switch between **Parallel** and **Perpendicular** modes and toggle **Replay** of the last attempt.

## Tests

Run the Playwright smoke tests against the local server:

```bash
npm test
```

This executes `npx playwright test`. The static server on port `8000` must be running while tests execute:

```bash
python3 -m http.server 8000 &
npx playwright test tests/smoke.test.js --project=chromium
```

## Architecture Overview

- `src/main.js` — Application bootstrap, render loop, replay integration, and input wiring.
- `src/physics/` — Cannon-es world, raycast vehicle, and obstacle helpers.
- `src/scene/` — Three.js scene management, parking scene construction, car model loading, visual effects (skid marks / smoke), and post-processing.
- `src/game/` — Parking judge, game state / scoring, tutorial hints, replay recorder, and replay player.
- `src/input/` — Keyboard input handling.
- `src/ui/` — HUD DOM updates.
- `tests/smoke.test.js` — End-to-end Playwright tests covering loading, driving, parking, collisions, replay, and rendering.

## Asset Generation

The car model (`assets/models/car_sedan.glb`) is generated procedurally by `tools/glb-generator/generate.js`. To regenerate it:

```bash
cd tools/glb-generator
node generate.js
```

This writes a self-contained GLB with a chassis, cabin, and four named wheels that match the physics dimensions used by `src/scene/CarModel.js`.

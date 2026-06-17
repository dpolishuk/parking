# Cartoon Parking Lesson Viewer

A browser-based parking simulator and interactive lesson viewer built with
Three.js, Cannon-es, and SVG diagrams. No build tools or bundlers are used;
ES modules are loaded directly by the browser via import maps.

## Quick Start

Run a local static server and open the app:

```bash
npm start
```

Then visit http://127.0.0.1:8001.

## Running Tests

The test suite uses Playwright and a small static server helper.

```bash
npm test
```

`npm test` starts the static server, runs the Playwright tests, and stops the
server automatically.

## Project Structure

```
.
├── index.html              # Main 3D parking simulator
├── lessons.html            # Interactive lesson viewer page
├── src/
│   ├── main.js             # Simulator bootstrap
│   ├── vehicleConfig.js    # Shared WHEELBASE / TRACK_WIDTH constants
│   ├── input/
│   │   └── KeyboardInput.js
│   ├── physics/
│   │   ├── World.js        # Cannon-es world setup
│   │   └── Vehicle.js      # Raycast vehicle wrapper
│   ├── scene/
│   │   ├── Scene.js        # Three.js scene/renderer wrapper
│   │   └── CarMesh.js      # Visual car mesh
│   └── lessons/
│       ├── main.js         # LessonsApp controller
│       ├── lessonData.js   # Lesson definitions
│       ├── svgUtils.js     # Shared SVG transform helpers
    │       ├── kinematicPath.js # Heading-aware path interpolation
│       ├── diagramRenderer.js
│       ├── diagramAnimator.js
│       ├── ackermannTracks.js
│       ├── TireTrailManager.js
│       ├── PracticeScene.js
│       └── CameraPresets.js
├── tests/
│   ├── ackermannTracks.test.js
│   ├── kinematicPath.test.js
│   ├── tireTrail.test.js
│   ├── smoke.test.js       # Main simulator smoke tests
│   └── lessons.test.js     # Lesson viewer tests
└── tools/
    ├── static-server.js
    └── run-tests.js
```

## How to Add a Lesson

1. Open `src/lessons/lessonData.js`.
2. Add a new top-level key to `LESSONS`, for example:

```js
backIn: {
    title: 'Back-in Parking',
    phases: [
        {
            id: 'position',
            caption: 'Position beside the spot',
            carPose: { x: 0, z: 8, yaw: 0 },
        },
        {
            id: 'reverse',
            caption: 'Reverse into the space',
            carPose: { x: -3, z: 5, yaw: Math.PI / 2 },
        },
        {
            id: 'center',
            caption: 'Center in the spot',
            carPose: { x: -3, z: 3.5, yaw: Math.PI / 2 },
        },
    ],
},
```

3. The selector in `lessons.html` will automatically render a new button.
4. Add a test case in `tests/lessons.test.js` if needed.

## Architecture Overview

- **Simulator (`index.html` + `src/main.js`)**: A full-window Three.js scene
  with a Cannon-es RaycastVehicle. Keyboard input drives the car and a camera
  follows from behind.
- **Lesson viewer (`lessons.html` + `src/lessons/main.js`)**: A split-pane UI
  with an SVG diagram on the left and an interactive practice scene on the
  right. `LessonsApp` coordinates a `DiagramRenderer`, `DiagramAnimator`, and
  `PracticeScene`.
- **Diagram rendering**: `DiagramRenderer` builds the SVG roadmap, path, and
  cartoon car. `DiagramAnimator` moves the car through phases using a single
  `requestAnimationFrame` loop. The diagram also renders Ackermann-correct
  wheel tracks (orange front, cyan rear) and steered wheel markers at each
  phase pose.
- **Practice scene**: `PracticeScene` reuses the same physics, vehicle, and
  scene classes as the simulator but renders inside a smaller container and
  supports camera presets. Driven wheels leave persistent tire trails whose
  geometry matches the same wheelbase and track width used in the SVG diagram.
- **Shared vehicle config**: `src/vehicleConfig.js` is the single source of
  truth for `WHEELBASE` (2.8 m) and `TRACK_WIDTH` (1.6 m), used by both the
  Cannon-es raycast vehicle and the SVG geometry helpers.
- **Test API**: Both apps expose a narrow `window.__*TestApi` object for
  Playwright tests instead of leaking the full application instances.

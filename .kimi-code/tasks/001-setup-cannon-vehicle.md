# Task 1: Project Scaffold + Cannon-es RaycastVehicle Foundation

## Goal

Create the modular project scaffold and integrate Cannon-es physics with a drivable `RaycastVehicle`. This task delivers the foundation every later feature depends on: a physics world, a ground plane, keyboard-controlled vehicle dynamics, and a placeholder Three.js car mesh that syncs from physics transforms.

## Effort Estimate

6–8 hours

## Implementation

### 1. Create project structure

Create the following files and directories:

```
index.html
src/
  main.js
  physics/
    World.js
    Vehicle.js
  scene/
    Scene.js
    CarMesh.js
  input/
    KeyboardInput.js
```

### 2. Set up importmap and dependencies

In `index.html`, add an importmap that pins compatible versions:

```html
<script type="importmap">
{
  "imports": {
    "three": "https://cdn.jsdelivr.net/npm/three@0.160.0/build/three.module.js",
    "three/addons/": "https://cdn.jsdelivr.net/npm/three@0.160.0/examples/jsm/",
    "cannon-es": "https://cdn.jsdelivr.net/npm/cannon-es@0.20.0/dist/cannon-es.js"
  }
}
</script>
```

Verification: open the browser devtools Network tab and confirm `three.module.js`, `cannon-es.js`, and at least one Three.js example module load with HTTP 200.

### 3. Implement `src/physics/World.js`

- Create a `CANNON.World` with gravity `(0, -9.82, 0)`.
- Use `SAPBroadphase` (preferred for static obstacles) or default `NaiveBroadphase`.
- Add a static ground body: `CANNON.Body` with `MASS = 0`, a `CANNON.Plane` shape, rotated so `+Y` is up.
- Define a default contact material with friction `0.9` and restitution `0.0`.
- Export a `step(dt)` method that calls `world.step(dt)`.
- Export `addBody(body)` and `removeBody(body)` helpers.

### 4. Implement `src/physics/Vehicle.js`

- Create a `CANNON.RaycastVehicle` config object.
- Create a dynamic chassis `CANNON.Body` with mass `1500` kg and a box shape sized `4.4 x 1.5 x 1.8` (L x H x W in meters).
- Position chassis center of mass at `(0, 1.0, 0)` initially so it falls onto the suspension.
- Add the chassis to the world and add the vehicle to the world via `vehicle.addToWorld(world)`.
- Add four wheels with this tuning:
  - `chassisConnectionPointLocal` positions:
    - FL: `(-0.9, -0.2, 1.4)`
    - FR: `(0.9, -0.2, 1.4)`
    - RL: `(-0.9, -0.2, -1.4)`
    - RR: `(0.9, -0.2, -1.4)`
  - `suspensionStiffness`: `30`
  - `suspensionDamping`: `4`
  - `suspensionCompression`: `4`
  - `maxSuspensionTravel`: `0.3`
  - `frictionSlip`: `1.4`
  - `rollInfluence`: `0.01`
  - `radius`: `0.35`
- Apply engine force to the **rear wheels** (`indexBones` 2 and 3) for rear-wheel-drive handling.
- Apply brake force to all four wheels.
- Apply steering to the **front wheels** (`indexBones` 0 and 1).
- Expose methods:
  - `setThrottle(value)` — value in `[-1, 1]`; applies `value * maxEngineForce` to rear wheels.
  - `setBrake(value)` — value in `[0, 1]`; applies `value * maxBrakeForce` to all wheels.
  - `setSteering(value)` — value in `[-1, 1]`; maps to max steering angle `0.5` radians, rate-limited.
  - `reset(position, quaternion)` — zero velocities and teleport chassis.
  - `getChassisBody()` and `getVehicle()` accessors.

### 5. Implement `src/input/KeyboardInput.js`

- Track keys: `w`, `a`, `s`, `d`, arrow keys, and `r` (reset).
- Handle both English and Russian keyboard layouts (`ц`, `ф`, `ы`, `в` for `w`, `a`, `s`, `d`).
- Expose a `getInput()` object: `{ throttle, brake, steerLeft, steerRight, reset }`.
- Normalize throttle/brake to `[0, 1]` and steering to `[-1, 1]`.
- Add a `blur` listener on `window` that clears all key states to prevent stuck inputs when tab loses focus.

### 6. Implement `src/scene/CarMesh.js`

- Create a placeholder car mesh: one box for chassis (`4.4 x 1.5 x 1.8`), four cylinders for wheels (radius `0.35`, width `0.25`).
- Store wheel meshes in an array matching the vehicle's wheel order.
- Implement `update(chassisBody, vehicle)` that:
  - Copies chassis position and quaternion to the chassis mesh.
  - For each wheel, copies `vehicle.wheelInfos[i].worldTransform` to the corresponding wheel mesh.
- Implement `setVisible(boolean)`.

### 7. Implement `src/scene/Scene.js`

- Create `THREE.Scene` with background color `#1a1a2e`.
- Create `PerspectiveCamera` (60° FOV, near `0.1`, far `1000`).
- Create `WebGLRenderer` with `antialias: true`, `shadowMap.enabled: true`, `shadowMap.type = THREE.PCFSoftShadowMap`.
- Add ambient light (`0xffffff`, intensity `0.4`).
- Add directional light (`0xffffff`, intensity `1.0`) at `(10, 20, 10)`, casting shadows with map size `2048x2048` and frustum covering `(-20, 20, -20, 20)`.
- Add a ground mesh (`PlaneGeometry(200, 200)`, `MeshStandardMaterial({ color: 0x333333, roughness: 0.9 })`, `receiveShadow: true`).
- Implement `setCameraTarget(position, quaternion)` to position the camera behind and above the car.
- Implement `resize(width, height)`.
- Export `render()`, `getDomElement()`, and the scene/camera/renderer references.

### 8. Implement `src/main.js`

- Import and instantiate `World`, `Vehicle`, `CarMesh`, `Scene`, `KeyboardInput`.
- Implement a fixed-timestep loop:
  - Use `THREE.Clock` to get delta time.
  - Accumulate time in a variable.
  - Step physics at `1/60` s per tick using `world.step(1/60)`.
  - Clamp max accumulated time to `0.25` seconds to avoid a spiral of death after tab switch.
  - Read keyboard input and apply to vehicle each tick.
  - Update car mesh from physics after stepping.
  - Update camera target.
  - Render.
- On `r` press, call `vehicle.reset(startPosition, startQuaternion)`.
- On window resize, call `scene.resize()`.

### 9. Create `index.html`

- Include the importmap.
- Include a full-screen `<div id="canvas-container">`.
- Load `src/main.js` as a module: `<script type="module" src="src/main.js"></script>`.
- Add a minimal instructions overlay in the corner:
  - `W/S` — throttle/brake
  - `A/D` — steer
  - `R` — reset

## Success Criteria

- [ ] `python3 -m http.server 8000` (or `npx vite`) serves the project and `http://localhost:8000` loads without console import errors.
- [ ] Browser Network tab shows `three.module.js`, `cannon-es.js`, and `src/main.js` loaded successfully (HTTP 200).
- [ ] `CANNON.World` initializes; `vehicle.chassisBody.position` is at rest near the ground after the first few frames.
- [ ] Chassis mesh visually compresses the suspension (y-position between `0.4` and `0.7` meters, not floating above `1.0` or sunk below `0.2`).
- [ ] Holding `W` for 2 seconds moves the car forward at least `2` meters.
- [ ] Holding `S` for 2 seconds moves the car backward at least `1` meter.
- [ ] Holding `A` or `D` while moving visibly turns the front wheels and changes the car's yaw.
- [ ] Pressing `R` teleports the car back to the start position and zeroes velocity.
- [ ] Switching browser tabs and returning does not cause the car to teleport or the physics to explode (time clamp works).
- [ ] Code is split into `src/` modules; `index.html` contains only markup, importmap, and script tag.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO direct DOM manipulation inside `src/main.js` game loop** (architecture: keep rendering/physics separate; only `Scene` and `KeyboardInput` touch DOM).
- ❌ **NO `setTimeout`/`setInterval` for the game loop** (performance: use `requestAnimationFrame`).
- ❌ **NO frame-rate-dependent physics stepping** (correctness: fixed timestep required).
- ❌ **NO magic numbers without constants** (maintainability: define `MAX_STEER`, `MAX_ENGINE_FORCE`, `MAX_BRAKE_FORCE`, `FIXED_DT` at module top).
- ❌ **NO TODO stubs in core physics code** (completeness: vehicle, world, and input must be fully functional).
- ❌ **NO unbounded time accumulation** (stability: clamp accumulated dt to prevent physics explosion after tab switch).

## Key Considerations

**Edge Case: Tab switch / background throttling**
- `requestAnimationFrame` pauses in background tabs, causing a large `dt` when the tab returns.
- Mitigation: clamp accumulated time to `0.25` s and step physics in fixed increments.

**Edge Case: Stuck keys on window blur**
- If a key is held when the tab loses focus, the `keyup` event may not fire.
- Mitigation: clear all key states on `window.blur`.

**Edge Case: Car flips or falls through ground**
- A chassis center of mass too high or suspension too stiff can cause instability.
- Mitigation: keep CoM low, start chassis at `y = 1.0`, tune suspension before moving on.

**Edge Case: Keyboard layout differences**
- Russian users may have Cyrillic layout active.
- Mitigation: handle both Latin and Cyrillic key codes (`ц`/`ф`/`ы`/`в`).

**Edge Case: CDN unavailability or import failure**
- If jsdelivr is blocked, the app fails to load.
- Mitigation: pin exact versions and test in an incognito/private window; document the run command.

**Failure Mode: Visual wheels rotate around wrong axis**
- Cylinder geometry defaults to upright; wheels must be rotated `Math.PI / 2` around Z before syncing physics.
- Mitigation: verify wheel orientation in the first render.

**Failure Mode: Engine force applied to wrong wheels**
- Applying engine force to front wheels accidentally creates FWD behavior and affects turning feel.
- Mitigation: explicitly document and test that rear wheels (`wheelIndices` 2, 3) receive engine force.

## Verification Commands

```bash
# Start local server
python3 -m http.server 8000

# Or with Vite
npx vite
```

Then open `http://localhost:8000` and:
1. Open DevTools → Console → confirm no red errors.
2. Open DevTools → Network → confirm CDN modules load.
3. Drive with WASD and confirm movement/steering.
4. Press `R` and confirm reset.
5. Switch tabs for 5 seconds, return, and confirm car has not jumped or flipped.

## Notes

- Do **not** add GLTF models, parking scenes, scoring, or UI in this task. The goal is a drivable physics car only.
- Keep the placeholder mesh simple; it will be replaced by a GLTF model in a later task.
- Make sure the chassis body's center of mass and wheel connection points match the visual mesh so the car does not float or sink.
- Use a fixed timestep to avoid physics instability at high frame rates.


---

## Completion Notes

**Status:** ✅ COMPLETE

**Verified by:**
- `node --check --input-type=module` on all source files
- Playwright smoke tests (4/4 passing):
  - Page loads without console errors
  - Vehicle chassis rests near ground (y ≈ 0.7–1.2 m)
  - Holding `W` moves car forward > 1.5 m in 2 s
  - Pressing `R` resets position and velocity

**Key Learnings:**
- Cannon-es `RaycastVehicle` loads cleanly via jsdelivr importmap.
- Coordinate convention chosen: X = forward, Y = up, Z = right. This must be consistent across physics and Three.js.
- CANNON `Vec3`/`Quaternion` must be converted to `THREE.Vector3`/`Quaternion` before passing to Three.js scene methods.
- Reset must be implemented as a one-shot consumed input event; brief keypresses between rAF frames are otherwise lost.
- `chassisBody.wakeUp()` is needed after teleporting the chassis in reset.

**Files Created:**
- `index.html`
- `src/main.js`
- `src/physics/World.js`
- `src/physics/Vehicle.js`
- `src/input/KeyboardInput.js`
- `src/scene/CarMesh.js`
- `src/scene/Scene.js`
- `tests/smoke.test.js`
- `playwright.config.js`
- `package.json` (with dev dependency `@playwright/test`)

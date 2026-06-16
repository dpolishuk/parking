# Task 2: Build Parallel and Perpendicular Parking Scenes

## Goal

Create the two parking environments — parallel and perpendicular — with matching visual meshes and Cannon-es physics bodies. Each scene includes the target parking zone, surrounding obstacles (curbs, poles, parked cars, walls), and a mode-specific reset position for the vehicle.

## Effort Estimate

6–8 hours

## Implementation

### 1. Create `src/scene/ParkingScene.js`

Implement a `ParkingScene` class that owns all environment meshes and can be rebuilt for a given mode.

- Constructor signature: `constructor(threeScene, world)` where `world` is the `World` instance from `src/physics/World.js`.
- `build(mode)` clears the previous environment and builds the requested mode. Valid modes: `'parallel'`, `'perpendicular'`.
- `clear()` removes all meshes tagged with `userData.isParkingElement = true` from the Three.js scene and removes all tracked physics bodies from the Cannon-es world.
- For every created mesh, set `mesh.userData.isParkingElement = true`. For obstacle meshes, also set `mesh.userData.isObstacle = true`.
- Track created physics bodies in `this.bodies` and created meshes in `this.meshes` for cleanup.
- Dispose geometries and materials during `clear()` where feasible (not shared materials).
- Store the target zone mesh in `this.targetZone` so the judge/HUD can reference it later.

### 2. Parallel scene (exact dimensions)

Coordinate system: X = forward (along the road), Y = up, Z = right.

Visual elements:
- Road plane: `PlaneGeometry(40, 12)`, dark gray, positioned at `(0, 0.005, 0)`.
- 5 parking spots along the negative-Z side of the road. Each spot is `5.5 m` long (X) by `2.5 m` wide (Z).
  - Spot centers are at `x = i * 6.0` for `i = -2, -1, 0, 1, 2`.
  - Each spot center is at `z = -4.5`.
- White painted lines (`PlaneGeometry`) for each spot boundary, height `0.02` above ground.
- Concrete curb: `BoxGeometry(31, 0.15, 0.3)`, positioned at `(0, 0.075, -6.5)`.
- Parked cars: one to the left of the target spot at `(-6.0, 0, -4.5)` and one to the right at `(6.0, 0, -4.5)`, both facing +X.
- Yellow poles: cylinders radius `0.08`, height `1.5`, positioned at `(-2.9, 0.75, -6.5)` and `(2.9, 0.75, -6.5)`.
- Target zone: green translucent plane `PlaneGeometry(5.3, 2.3)`, positioned at `(0, 0.03, -4.5)`, tagged `userData.isTargetZone = true`.

Physics elements:
- Curb body: static box `Box(15.5, 0.075, 0.15)` at `(0, 0.075, -6.5)`.
- Pole bodies: static cylinder `radius=0.08, height=1.5` at the two pole positions.
- Parked car bodies: kinematic box `Box(2.2, 0.75, 0.9)` at the two car positions (matching the visual car shape).

### 3. Perpendicular scene (exact dimensions)

Visual elements:
- Main lane: `PlaneGeometry(30, 6)`, positioned at `(0, 0.005, 7)`.
- 5 parking spots perpendicular to the lane, on the positive-Z side. Each spot is `2.5 m` wide (X) by `5.0 m` deep (Z).
  - Spot centers at `x = i * 3.0` for `i = -2, -1, 0, 1, 2`.
  - Each spot center at `z = 3.5`.
- White painted lines for each spot boundary.
- Back wall: `BoxGeometry(13, 0.2, 0.3)` at `(0, 0.1, 6.2)`.
- Parked cars: at `(-3.0, 0, 3.5)` and `(3.0, 0, 3.5)`, both facing +Z.
- Yellow poles: at `(-1.2, 0.75, 6.0)` and `(1.2, 0.75, 6.0)`.
- Target zone: green translucent plane `PlaneGeometry(2.3, 4.8)` at `(0, 0.03, 3.5)`, tagged `userData.isTargetZone = true`.

Physics elements:
- Back wall body: static box `Box(6.5, 0.1, 0.15)` at `(0, 0.1, 6.2)`.
- Pole bodies: static cylinders at the two pole positions.
- Parked car bodies: kinematic boxes at the two car positions, rotated 90° to face +Z.

### 4. Create `src/physics/Obstacles.js`

Helper functions. All positions/sizes are in meters.

- `createBoxBody(world, position, halfExtents, options = {})`
  - `options.mass` default `0` (static); set to `0` for static, `null` or `0` for kinematic if `isKinematic: true`.
  - `options.isKinematic` default `false`.
  - Returns `CANNON.Body`.
  - Uses `world.defaultMaterial` for the shape material.

- `createCylinderBody(world, position, radius, height, options = {})`
  - Static cylinder body aligned along the Y-axis.
  - Returns `CANNON.Body`.

- `createKinematicCarBody(world, position, quaternion)`
  - Creates a kinematic box matching the player chassis half-extents (`CHASSIS_LENGTH/2`, `CHASSIS_HEIGHT/2`, `CHASSIS_WIDTH/2`).
  - Returns `CANNON.Body`.

Important: `World` must expose `defaultMaterial` (already done in Task 1). If it does not, add `getDefaultMaterial()` to `World.js` as part of this task.

### 5. Update `src/scene/Scene.js`

- Ensure the constructor stores `this.scene` and exposes it via `getScene()`.
- Add `addToScene(object)` helper that forwards to `this.scene.add(object)`.

### 6. Update `src/physics/Vehicle.js`

- Import or define mode start transforms:
  ```js
  const MODE_STARTS = {
    parallel: { position: { x: 0, y: 1.0, z: 6 }, quaternion: [0, 0, 0, 1] },
    perpendicular: { position: { x: 0, y: 1.0, z: 10 }, quaternion: [0, 0, 0, 1] },
  };
  ```
- Add `setMode(mode)` method that updates `this.startPosition` and `this.startQuaternion` from `MODE_STARTS[mode]`.
- Rename or extend `reset()` to use the current mode start transform.
- Ensure `reset()` calls `this.chassisBody.wakeUp()` (already done in Task 1).

### 7. Update `src/main.js`

- Import `ParkingScene`.
- After creating `world` and `scene`, create `parkingScene = new ParkingScene(scene.getScene(), world)`.
- Set default mode: `parkingScene.build('parallel')` and `vehicle.setMode('parallel')`.
- Expose `window.setMode(mode)`:
  ```js
  window.setMode = (mode) => {
      parkingScene.build(mode);
      vehicle.setMode(mode);
      vehicle.reset();
  };
  ```
- On `R` reset, call `vehicle.reset()` (which uses the current mode start).

### 8. Update `index.html`

Add mode-switch buttons inside the HUD panel, above the instructions:

```html
<div class="mb-3">
    <label class="text-xs text-gray-400 uppercase tracking-wider">Режим парковки</label>
    <div class="flex gap-2 mt-1">
        <button onclick="setMode('parallel')" id="btn-parallel" class="px-3 py-1.5 rounded text-sm bg-blue-600 hover:bg-blue-500 transition">Parallel</button>
        <button onclick="setMode('perpendicular')" id="btn-perpendicular" class="px-3 py-1.5 rounded text-sm bg-gray-700 hover:bg-gray-600 transition">Perpendicular</button>
    </div>
</div>
```

Update `window.setMode` to toggle button active classes:
- Active: `px-3 py-1.5 rounded text-sm bg-blue-600 hover:bg-blue-500 transition`
- Inactive: `px-3 py-1.5 rounded text-sm bg-gray-700 hover:bg-gray-600 transition`

### 9. Add `src/game/ParkingJudge.js`

A minimal judge for later expansion:
- Constructor takes the Three.js scene and finds the target zone mesh via `scene.getObjectByProperty('isTargetZone', true)`.
- `update(carPosition, carQuaternion)` computes:
  - `distanceToTarget`: Euclidean distance from car center to target zone center.
  - `angleError`: absolute yaw difference between car and target zone orientation.
- Expose getters: `getDistanceToTarget()`, `getAngleError()`.

This class is not yet wired into scoring; it is preparation for Task 4.

## Success Criteria

- [ ] `ParkingScene.build('parallel')` creates exactly 1 target zone, 1 curb, 2 poles, 2 parked cars, road plane, line markers, and matching physics bodies (8 physics bodies total: 1 curb + 2 poles + 2 parked cars + road not counted + 2 line markers not physical).
- [ ] `ParkingScene.build('perpendicular')` creates exactly 1 target zone, 1 back wall, 2 poles, 2 parked cars, lane plane, line markers, and matching physics bodies.
- [ ] After calling `setMode('perpendicular')` from `parallel`, the old environment meshes and physics bodies are removed; `scene.children` count does not grow by more than the expected new scene elements.
- [ ] Driving the player car into a curb, pole, or parked car reduces speed to near zero (collision response works); speed does not stay constant as if the obstacle were not there.
- [ ] The target zone is visible as a green translucent plane in both modes and is tagged `userData.isTargetZone = true`.
- [ ] Pressing `R` resets the car to the mode-appropriate start position (parallel: z ≈ 6; perpendicular: z ≈ 10) with near-zero velocity.
- [ ] Switching modes 3 times in a row does not produce duplicate meshes or console errors.
- [ ] Playwright smoke tests from Task 1 still pass.
- [ ] New Playwright test added: loads page, clicks Perpendicular button, waits 1 s, verifies `window.app.parkingScene.targetZone` exists and is visible.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO collision-less visual obstacles** (validation: every curb, pole, wall, and parked car must have a physics body).
- ❌ **NO memory leaks on mode switch** (correctness: remove old meshes and physics bodies before building new ones; dispose geometries/materials).
- ❌ **NO hard-coded world coordinates scattered across files** (maintainability: centralize mode dimensions in `ParkingScene`).
- ❌ **NO TODO stubs for obstacle physics** (completeness: physics bodies are required in this task).
- ❌ **NO direct mutation of Three.js scene graph outside `Scene`/`ParkingScene`** (architecture: rendering layer owns scene modifications).
- ❌ **NO mixing of CANNON and THREE math types** (correctness: convert `CANNON.Vec3`/`Quaternion` to `THREE.Vector3`/`Quaternion` before Three.js calls, learned from Task 1).

## Key Considerations

**Edge Case: Mode switch while car is moving**
- The car should be reset to the mode start position, not left wherever it was.
- Mitigation: `window.setMode` always calls `vehicle.setMode(mode)` and `vehicle.reset()` after rebuilding the scene.

**Edge Case: Rebuilding scene repeatedly**
- Must clean up old meshes and physics bodies to avoid duplicates and stale collisions.
- Mitigation: track all created objects and dispose in `clear()`. Verify by switching modes 3 times and checking `scene.children.length` is stable.

**Edge Case: Parked car overlap with player start position**
- Ensure reset position does not spawn the player inside a parked car or obstacle.
- Mitigation: parallel start at z = 6 (road center), perpendicular start at z = 10 (lane), both away from parked cars.

**Edge Case: Car spawned inside ground after reset**
- If start y is too low, wheels may intersect the ground and cause instability.
- Mitigation: keep start y = 1.0; let suspension settle.

**Failure Mode: Curb too high**
- A curb that is too tall or too close can flip the car on spawn.
- Mitigation: keep curb height = 0.15 m and place it behind the parking spots, not in the driving lane.

**Failure Mode: Parked car bodies not aligned with visual cars**
- Misaligned kinematic bodies create invisible collisions or gaps.
- Mitigation: parked car visual and physics must use the same position and quaternion; verify by driving slowly into a parked car.

**Failure Mode: Target zone lost after mode switch**
- `ParkingJudge` looks up target zone by `userData.isTargetZone`; if `clear()` removes it, the judge must refresh on rebuild.
- Mitigation: `ParkingScene` stores `this.targetZone` after each build; `ParkingJudge` reads from `parkingScene.targetZone` if available.

## Verification Commands

```bash
# Start server
python3 -m http.server 8000

# Run smoke tests
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Open `http://localhost:8000`.
2. Confirm parallel scene loads with green target zone, curb, poles, and parked cars.
3. Drive into a pole; the car should stop/bounce.
4. Click **Perpendicular**; confirm scene rebuilds with the target zone rotated 90°.
5. Press `R`; car should reset to the lane in front of the perpendicular spots.
6. Switch modes 3 times; no duplicates and no console errors.

## Notes

- Do not add scoring, tutorial, GLTF models, or HUD polish in this task. Focus on the environments and collisions.
- Keep the placeholder car mesh; it will be replaced later.
- Reuse the obstacle-creation patterns from `Obstacles.js` for consistency.

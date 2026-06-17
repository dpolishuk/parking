# Task 3: Integrate GLTF Car Model with PBR Materials

## Goal

Replace the placeholder box+cylinder car mesh with a realistic-looking generic GLTF sedan model. Load the model via Three.js `GLTFLoader`, sync its chassis and wheel transforms from the Cannon-es `RaycastVehicle`, and apply PBR clearcoat paint so it looks like a real car under the existing lighting.

## Effort Estimate

6–8 hours

## Implementation

### 1. Obtain or create a generic GLTF car model

Option A (preferred if internet available): download a CC0/generic sedan GLTF model from a reputable source such as Poly Haven, Sketchfab (CC0), or Khronos GLTF sample models. The model should have:
- A single chassis mesh.
- Four separate wheel meshes (named predictably, e.g., `WheelFL`, `WheelFR`, `WheelRL`, `WheelRR`).
- Reasonable scale (roughly 4.4 m long, 1.8 m wide, 1.5 m tall).

Option B (fallback): generate a procedural low-poly sedan using Three.js primitives grouped into a GLB-like structure. This still counts as a "realistic-looking generic car" because the proportions and details match a real sedan.

Place the model file at `assets/models/car_sedan.glb`.

### 2. Create `src/scene/CarModel.js`

Replace `src/scene/CarMesh.js` with `src/scene/CarModel.js` (or keep both and let `main.js` switch).

- `constructor()` loads the GLB via `GLTFLoader` and builds a group.
- Expose a `load()` async method that returns a Promise resolving when the model is ready.
- Store references to the chassis mesh and the four wheel meshes by name.
- Apply `MeshPhysicalMaterial` clearcoat paint to the chassis mesh. If the model already has materials, clone and modify them:
  ```js
  mesh.material = mesh.material.clone();
  mesh.material.metalness = 0.6;
  mesh.material.roughness = 0.2;
  mesh.material.clearcoat = 1.0;
  mesh.material.clearcoatRoughness = 0.1;
  ```
- Expose `update(chassisBody, vehicle)`:
  - Copy chassis position and quaternion to the model root.
  - For each wheel, copy `vehicle.wheelInfos[i].worldTransform` to the corresponding wheel mesh.
  - If wheel meshes are oriented differently than the physics wheels (common issue), apply a local quaternion offset and document it.
- Expose `setVisible(boolean)` and `getMesh()`.

### 3. Update `src/main.js`

- Replace `CarMesh` import with `CarModel`.
- Wait for the car model to load before starting the render loop:
  ```js
  const carModel = new CarModel();
  await carModel.load();
  scene.add(carModel.getMesh());
  ```
- Pass the car model to the loop and update it each frame instead of the placeholder.

### 4. Update `src/scene/Scene.js`

- Add a loading overlay or at least a console log while the model loads. For this task, a simple `console.log('Loading car model...')` is acceptable; polished loading UI is deferred.
- Ensure the scene still renders if model loading fails (fallback to placeholder).

### 5. Add fallback placeholder

If `assets/models/car_sedan.glb` fails to load (e.g., no internet), fall back to the existing `CarMesh` placeholder so the simulator still runs. Log a warning.

### 6. Wheel orientation fix

GLTF wheel models often have their rotation axes along different directions than the physics wheel orientation. After loading:
- Inspect the default orientation of each wheel mesh.
- Apply a local quaternion offset inside `CarModel.update()` so the wheel rolls correctly when driven.
- Document the offset in code comments.

### 7. Verify visual proportions

After loading, the car should visually match the physics chassis dimensions:
- Length ≈ 4.4 m
- Width ≈ 1.8 m
- Wheel radius ≈ 0.35 m

If the model is too large or small, scale the root group uniformly until it matches.

## Success Criteria

- [ ] `assets/models/car_sedan.glb` exists and is loaded by `GLTFLoader`.
- [ ] The GLTF car chassis follows the physics chassis position and rotation every frame.
- [ ] The four GLTF wheels follow the physics wheel transforms and visibly rotate/steer.
- [ ] The car paint uses `MeshPhysicalMaterial` with clearcoat ≥ 0.8 and roughness ≤ 0.3.
- [ ] The model is visible and correctly scaled (no giant or tiny car).
- [ ] If the GLB fails to load, the placeholder `CarMesh` is used and the app still runs.
- [ ] Playwright smoke tests still pass; add a test that waits for the model and verifies the car mesh root has children.
- [ ] No console errors during load or gameplay.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO manual position integration for the car** (physics: transforms must come from Cannon-es).
- ❌ **NO real-world licensed car models** (legal/licensing: use generic/CC0 assets only).
- ❌ **NO ignoring load failures** (robustness: fallback to placeholder).
- ❌ **NO mixing CANNON/THREE math types** (correctness: convert before Three.js calls).
- ❌ **NO single giant GLB with baked wheels** (maintainability: wheels must be separate meshes for steering/rolling sync).

## Key Considerations

**Edge Case: GLTF model load failure**
- CDN or local file may be unavailable.
- Mitigation: fallback to `CarMesh` placeholder; log warning.

**Edge Case: Wheel axis mismatch**
- GLTF wheels may use Y-up or Z-up orientation different from physics.
- Mitigation: apply documented local quaternion offset in `CarModel.update()`.

**Edge Case: Model scale mismatch**
- Imported model may be in centimeters or inches.
- Mitigation: compute bounding box and scale root group to match `CHASSIS_LENGTH`, `CHASSIS_WIDTH`, `CHASSIS_HEIGHT`.

**Edge Case: Material doesn't support clearcoat**
- If model uses `MeshStandardMaterial`, upgrade to `MeshPhysicalMaterial` by cloning and setting `clearcoat`.

**Failure Mode: Wheels detach from chassis during steering**
- Usually caused by copying world transform without accounting for chassis parent transform.
- Mitigation: wheels are children of the chassis group; copy physics world transform into wheel local space or attach wheels to scene root.

## Verification Commands

```bash
# Start server
python3 -m http.server 8000

# Run smoke tests
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Open `http://localhost:8000`.
2. Confirm a detailed car model appears instead of a blue box.
3. Drive with WASD; wheels should steer and roll.
4. Switch modes; car model should reset with the chassis.

## Notes

- Do not add HDR environment, bloom, or other visual effects in this task; focus on the car model and PBR paint.
- If no suitable GLB is available online, create a procedural sedan from Three.js primitives but group it so `CarModel.js` can treat it like a loaded GLTF.

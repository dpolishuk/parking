# Task 6: Implement Replay Recording and Playback

## Goal

Record the player's parking attempt at a fixed timestep and play it back from a cinematic camera angle. This helps learners review what they did well or poorly.

## Effort Estimate

5–7 hours

## Implementation

### 1. Create `src/game/ReplayRecorder.js`

A recorder that captures snapshots every physics frame:

```js
{
    t: number,
    position: { x, y, z },
    quaternion: { x, y, z, w },
    wheelRotations: [number, number, number, number],
    steering: number,
}
```

Methods:
- `start()` — begin recording.
- `record(chassisBody, vehicle, dt)` — push a snapshot if enough time has passed.
- `stop()` — finalize recording.
- `getRecording()` — return the snapshot array.
- `clear()` — discard recording.

Use a fixed timestep interval (e.g., 1/60 s) and a maximum buffer length (e.g., 60 seconds) to bound memory.

### 2. Create `src/game/ReplayPlayer.js`

A playback controller that:
- Takes a recording array.
- Drives a separate ghost car mesh through the recorded transforms.
- Uses a cinematic camera that orbits or follows from a fixed angle.
- Supports play/pause and scrubbing by time index.

Methods:
- `play(recording)` — start playback from beginning.
- `pause()` / `resume()`.
- `seek(time)` — jump to a specific time.
- `update(dt)` — advance playback and update ghost mesh + camera.
- `isPlaying()`.

### 3. Ghost car mesh

Reuse `CarModel` or create a translucent clone. For replay, use a separate `CarModel` instance with:
- Lower opacity (e.g., 0.5).
- Emissive tint so it looks ghost-like.
- Disable physics (it is purely visual).

### 4. Update `src/main.js`

- Instantiate `ReplayRecorder`.
- During normal gameplay, call `recorder.record(...)` each physics step.
- On successful parking (`judge.isParked()`), call `recorder.stop()` and `replayPlayer.play(recording)`.
- During replay, disable physics input and drive the ghost car from the recording.
- Add a global `window.toggleReplay()` to switch between replay and live modes.

### 5. Update `index.html`

Add a replay button in the HUD:
```html
<button onclick="toggleReplay()" id="btn-replay" class="...">Replay</button>
```

### 6. Update `src/ui/HUD.js`

- Show replay status when active.
- Hide score/tutorial panels during replay.

### 7. Playwright tests

- Test 1: Complete a park and verify `window.app.replayRecorder.getRecording().length > 0`.
- Test 2: Click replay button and verify replay mode becomes active.
- Test 3: Verify ghost car exists and is visible during replay.

## Success Criteria

- [ ] Parking attempt is recorded at fixed timestep while driving.
- [ ] Recording stops when parking succeeds.
- [ ] Clicking replay shows a translucent ghost car retracing the attempt.
- [ ] Cinematic camera is used during replay (different from follow camera).
- [ ] Replay can be toggled on/off.
- [ ] Memory usage is bounded (max 60 seconds of snapshots).
- [ ] Playwright tests added for recording and replay toggle.
- [ ] All smoke tests pass.

## Anti-Patterns (FORBIDDEN)

- ❌ **NO recording every render frame** (correctness: fixed timestep recording).
- ❌ **NO unbounded recording buffer** (memory: cap at max attempt length).
- ❌ **NO physics simulation during replay** (architecture: replay is visual-only).
- ❌ **NO TODO stubs for replay logic** (completeness: core requirement).

## Key Considerations

**Edge Case: Recording during mode switch**
- Should clear the recording and start fresh.
- Mitigation: `startAttempt` in GameState also calls `recorder.clear()`.

**Edge Case: Replay buffer too large**
- Long attempts could consume memory.
- Mitigation: cap at 60 seconds (3600 snapshots at 60 Hz).

**Edge Case: User drives during replay**
- Input should be ignored during replay.
- Mitigation: `main.js` checks `replayPlayer.isPlaying()` before applying input.

**Failure Mode: Ghost car not visible**
- May be rendered behind the live car or environment.
- Mitigation: ghost car uses emissive/translucent material and is added to scene.

## Verification Commands

```bash
python3 -m http.server 8000
npx playwright test tests/smoke.test.js --project=chromium
```

Manual verification:
1. Park successfully.
2. Click Replay; ghost car replays the maneuver from a cinematic angle.
3. Press Replay again or reset to exit replay mode.

## Notes

- Do not add visual effects (HDR/bloom/headlights) in this task.
- Keep replay UI minimal; polish is deferred to Task 7.

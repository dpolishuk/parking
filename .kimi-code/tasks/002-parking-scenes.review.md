# SRE Task Refinement Review

## Task: Build Parallel and Perpendicular Parking Scenes

### Overall Assessment

**APPROVE ✅**

The task is ready for implementation. It has exact dimensions, clear module boundaries, measurable success criteria, and strong edge-case coverage informed by Task 1 learnings.

### 8-Category Review

| Category | Status | Notes |
|----------|--------|-------|
| 1. Granularity | ✅ | 6–8 hours, fits target. |
| 2. Implementability | ✅ | File paths, constructor signatures, exact coordinates, and physics body specs provided. |
| 3. Success Criteria | ✅ | 9 measurable criteria including object counts, collision response, and stability after repeated mode switches. |
| 4. Dependencies | ✅ | Depends on Task 1; correct blocking relationship. |
| 5. Safety & Quality | ✅ | Anti-patterns include collision-less obstacles, memory leaks, scattered coordinates, TODO stubs, and CANNON/THREE type mixing. |
| 6. Edge Cases | ✅ | Covers mode switch while moving, repeated rebuilds, spawn overlap, ground intersection, curb height, body alignment, and target zone lookup. |
| 7. Red Flags | ✅ | No placeholder text. |
| 8. Test Meaningfulness | ✅ | Tests verify real bugs: duplicate meshes after repeated switches, collision response (speed change), target zone existence after mode switch. |

### Strengthening Applied

- Replaced approximate dimensions with exact coordinates and sizes for both modes.
- Made `ParkingJudge` a required deliverable instead of optional.
- Added explicit object-count success criterion.
- Added anti-pattern forbidding CANNON/THREE math type mixing based on Task 1 learning.
- Added edge cases for spawn-inside-ground and target-zone lookup failure.
- Added repeated-mode-switch stability test.
- Specified that `World.defaultMaterial` must be exposed.

### Open Risks

- Kinematic parked cars will not react to collisions (they are immovable). This matches the epic requirement for realistic collision response from the player's perspective but means the parked cars themselves won't be pushed.
- Exact coordinate values may need minor tuning during implementation if the visual mesh and physics body feel mismatched; this is expected and does not invalidate the plan.

### Recommendation

Proceed to `/skill:executing-plans` to implement Task 2.

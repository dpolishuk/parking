import * as THREE from 'three';
import { World, FIXED_DT } from '../physics/World.js';
import { CHASSIS_LENGTH, CHASSIS_WIDTH, Vehicle } from '../physics/Vehicle.js';
import { CarMesh } from '../scene/CarMesh.js';
import { Scene } from '../scene/Scene.js';
import { KeyboardInput } from '../input/KeyboardInput.js';
import { CameraPresets } from './CameraPresets.js';
import { LESSONS } from './lessonData.js';
import { TireTrailManager } from './TireTrailManager.js';

const MAX_ACCUMULATED_TIME = 0.25;
const MOVING_SPEED_KMH = 0.5;
const TRAIL_SAMPLE_MIN_HORIZONTAL_SPEED_KMH = 0.05;
const VEHICLE_HALF_WIDTH = CHASSIS_WIDTH / 2;
const VEHICLE_HALF_LENGTH = CHASSIS_LENGTH / 2;
const INCIDENT_EPSILON = 1e-6;
const PHYSICS_YAW_OFFSET = Math.PI / 2;

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function normalizeAngle(angle) {
    if (!isFiniteNumber(angle)) return NaN;

    const fullTurn = Math.PI * 2;
    let normalized = (angle + Math.PI) % fullTurn;
    if (normalized < 0) {
        normalized += fullTurn;
    }
    return normalized - Math.PI;
}

function headingDifference(actualYaw, targetYaw) {
    return Math.abs(normalizeAngle(actualYaw - targetYaw));
}

function lessonYawToPhysicsYaw(yaw) {
    if (!isFiniteNumber(yaw)) return NaN;
    return normalizeAngle(-yaw - PHYSICS_YAW_OFFSET);
}

function physicsYawToLessonYaw(yaw) {
    if (!isFiniteNumber(yaw)) return NaN;
    return normalizeAngle(-yaw - PHYSICS_YAW_OFFSET);
}

function localPoseInGoalZone(finalPose, goalZone) {
    const dx = finalPose.x - goalZone.center.x;
    const dz = finalPose.z - goalZone.center.z;
    const yaw = goalZone.center.yaw;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    return {
        x: dx * cos + dz * sin,
        z: -dx * sin + dz * cos,
    };
}

function distancePointToSegment(point, from, to) {
    if (!from || !to) return null;

    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const lengthSquared = dx * dx + dz * dz;
    if (lengthSquared === 0) return null;

    const t = Math.max(0, Math.min(1, ((point.x - from.x) * dx + (point.z - from.z) * dz) / lengthSquared));
    const closest = {
        x: from.x + t * dx,
        z: from.z + t * dz,
    };

    return Math.hypot(point.x - closest.x, point.z - closest.z);
}

function hasFinitePoint(point) {
    return isFiniteNumber(point?.x) && isFiniteNumber(point?.z);
}

function scenarioItemText(item) {
    return [
        item?.id,
        item?.type,
        item?.role,
    ].filter(Boolean).join(' ').toLowerCase();
}

function findScenarioLine(lesson, matcher) {
    for (const collectionName of ['boundaries', 'markers']) {
        const collection = lesson?.scenario?.[collectionName];
        if (!Array.isArray(collection)) continue;

        const line = collection.find(item => {
            if (!item?.from || !item?.to) return false;
            const text = [
                item.id,
                item.type,
                item.role,
            ].filter(Boolean).join(' ').toLowerCase();
            return matcher(text);
        });

        if (line) return line;
    }

    return null;
}

function lineNormal(from, to) {
    if (!hasFinitePoint(from) || !hasFinitePoint(to)) return null;

    const dx = to.x - from.x;
    const dz = to.z - from.z;
    const length = Math.hypot(dx, dz);
    if (length === 0) return null;

    return { x: -dz / length, z: dx / length };
}

function vehicleHalfExtentAlongNormal(pose, normal) {
    const lateralAxis = { x: Math.cos(pose.yaw), z: Math.sin(pose.yaw) };
    const longitudinalAxis = { x: -Math.sin(pose.yaw), z: Math.cos(pose.yaw) };
    return Math.abs(normal.x * lateralAxis.x + normal.z * lateralAxis.z) * VEHICLE_HALF_WIDTH
        + Math.abs(normal.x * longitudinalAxis.x + normal.z * longitudinalAxis.z) * VEHICLE_HALF_LENGTH;
}

function lineVehicleClearance(pose, line) {
    const distance = distancePointToSegment(pose, line?.from, line?.to);
    const normal = lineNormal(line?.from, line?.to);
    if (!isFiniteNumber(distance) || !normal) return null;

    return distance - vehicleHalfExtentAlongNormal(pose, normal);
}

function dot2D(a, b) {
    return a.x * b.x + a.z * b.z;
}

function orientedRectangle(pose, halfWidth, halfLength) {
    if (
        !isFiniteNumber(pose?.x)
        || !isFiniteNumber(pose?.z)
        || !isFiniteNumber(pose?.yaw)
        || !isFiniteNumber(halfWidth)
        || !isFiniteNumber(halfLength)
        || halfWidth < 0
        || halfLength < 0
    ) {
        return null;
    }

    const cos = Math.cos(pose.yaw);
    const sin = Math.sin(pose.yaw);
    return {
        center: { x: pose.x, z: pose.z },
        axes: [
            { x: cos, z: sin },
            { x: -sin, z: cos },
        ],
        halfExtents: [halfWidth, halfLength],
    };
}

function projectionRadius(rect, axis) {
    return Math.abs(dot2D(axis, rect.axes[0])) * rect.halfExtents[0]
        + Math.abs(dot2D(axis, rect.axes[1])) * rect.halfExtents[1];
}

function orientedRectanglesOverlap(a, b) {
    const centerDelta = {
        x: b.center.x - a.center.x,
        z: b.center.z - a.center.z,
    };

    for (const axis of [...a.axes, ...b.axes]) {
        const distance = Math.abs(dot2D(centerDelta, axis));
        if (distance > projectionRadius(a, axis) + projectionRadius(b, axis) + INCIDENT_EPSILON) {
            return false;
        }
    }

    return true;
}

function obstacleFootprintContact(pose, obstacle) {
    if (!obstacle?.id || !obstacle.pose || !obstacle.size) return null;

    const vehicleRect = orientedRectangle(pose, VEHICLE_HALF_WIDTH, VEHICLE_HALF_LENGTH);
    const obstacleRect = orientedRectangle(
        obstacle.pose,
        obstacle.size.width / 2,
        obstacle.size.length / 2
    );

    if (!vehicleRect || !obstacleRect || !orientedRectanglesOverlap(vehicleRect, obstacleRect)) {
        return null;
    }

    return {
        targetId: obstacle.id,
        obstacleId: obstacle.id,
        targetType: obstacle.type,
        targetRole: obstacle.role,
    };
}

function incidentIdentifier(incident) {
    return incident?.targetId
        ?? incident?.boundaryId
        ?? incident?.obstacleId
        ?? incident?.markerId
        ?? incident?.id
        ?? JSON.stringify(incident);
}

function mergeIncidents(accumulated, current) {
    const seen = new Set();
    const merged = [];

    for (const incident of [...(accumulated ?? []), ...(current ?? [])]) {
        const key = incidentIdentifier(incident);
        if (seen.has(key)) continue;

        seen.add(key);
        merged.push(incident);
    }

    return merged;
}

/**
 * Interactive 3D practice scene for the lessons page.
 *
 * PracticeScene owns a Three.js renderer, a Cannon-es physics world, and a
 * raycast vehicle. Its dispose() method tears down all of these resources so
 * that the scene can be recreated without leaking memory or event listeners.
 */
export class PracticeScene {
    /**
     * @param {string} [containerId='practice-container']
     * @param {string} [initialMode='parallel']
     */
    constructor(containerId = 'practice-container', initialMode = 'parallel') {
        this.mode = null;
        this.cameraName = 'topDown';
        this.startPose = { x: 0, y: 1.0, z: 0, yaw: 0 };

        this.clock = new THREE.Clock();
        this.accumulator = 0;
        this.isDisposed = false;
        this.animationFrameId = null;

        this.input = new KeyboardInput();
        this.world = new World();
        this.scene = new Scene(containerId);
        this.scene.getDomElement().dataset.testid = 'practice-canvas';

        this.carMesh = new CarMesh();
        this.scene.add(this.carMesh.getMesh());

        this.trailManager = new TireTrailManager(this.scene);

        this.vehicle = null;
        this.onAttemptReset = null;
        this.resetAttemptTracking();

        this._onResize = this.handleResize.bind(this);
        this.setupResize();
        this.setMode(initialMode);
        this.loop();
    }

    /** Attach the window resize listener. */
    setupResize() {
        window.addEventListener('resize', this._onResize);
    }

    /** Resize the renderer when the window or container changes size. */
    handleResize() {
        this.scene?.resizeToContainer();
    }

    /**
     * Derive the starting pose for a lesson from its first phase.
     * @param {string} mode
     * @returns {{ x: number, y: number, z: number, yaw: number }}
     */
    getStartPose(mode) {
        const lesson = LESSONS[mode];
        const pose = lesson?.phases?.[0]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        return {
            x: pose.x ?? 0,
            y: 1.0,
            z: pose.z ?? 0,
            yaw: pose.yaw ?? 0,
        };
    }

    /**
     * Switch the practice scene to a different lesson mode.
     * @param {string} mode
     */
    setMode(mode) {
        if (!LESSONS[mode]) {
            console.warn('Unknown practice mode:', mode);
            return;
        }

        this.trailManager?.clear();

        this.mode = mode;
        this.startPose = this.getStartPose(mode);
        const vehicleStartPose = {
            ...this.startPose,
            yaw: lessonYawToPhysicsYaw(this.startPose.yaw),
        };

        if (this.vehicle) {
            this.vehicle.setStartPose(vehicleStartPose);
            this.vehicle.reset();
        } else {
            this.vehicle = new Vehicle(this.world, {
                x: this.startPose.x,
                y: this.startPose.y,
                z: this.startPose.z,
            });
            this.vehicle.setStartPose(vehicleStartPose);
            this.vehicle.reset();
        }

        this.applyCameraPreset(this.cameraName);
        this.resetAttemptTracking();
    }

    /** Reset the vehicle to the current lesson start pose. */
    reset() {
        this.input?.clear();
        this.trailManager?.clear();
        this.vehicle?.reset();
        this.resetAttemptTracking();
        this.applyCameraPreset(this.cameraName);
        this.onAttemptReset?.();
    }

    /** Start a fresh score-tracking attempt without moving the vehicle. */
    startAttempt() {
        this.resetAttemptTracking();
    }

    /** Clear attempt metrics that are derived from controls and speed. */
    resetAttemptTracking() {
        this.currentSpeedKmh = 0;
        this.maxSpeedKmh = 0;
        this.corrections = 0;
        this.harshInputCount = 0;
        this.accumulatedIncidents = {
            contacts: [],
            boundaryCrossings: [],
        };
        this.observationChecks = {};
        this.lastDirection = 0;
        this.lastSteerSign = 0;
        this.lastInput = { throttle: 0, brake: 0, steer: 0 };
    }

    /**
     * Record whether the learner marked an observation prompt as completed.
     * @param {string} promptId
     * @param {boolean} checked
     */
    setObservationCheck(promptId, checked) {
        if (!promptId) return;
        this.observationChecks[promptId] = checked === true;
    }

    /**
     * Build the explicit observation state for the active lesson.
     * @param {object} [lesson]
     * @returns {Record<string, boolean>}
     */
    getObservationChecks(lesson = LESSONS[this.mode]) {
        const checks = {};
        for (const prompt of lesson?.observationPrompts ?? []) {
            if (prompt?.id) {
                checks[prompt.id] = this.observationChecks?.[prompt.id] === true;
            }
        }
        return checks;
    }

    /**
     * Change the active camera preset.
     * @param {string} name
     */
    setCamera(name) {
        if (!CameraPresets[name]) {
            console.warn('Unknown camera preset:', name);
            return;
        }
        this.cameraName = name;
        this.applyCameraPreset(name);
    }

    /**
     * Apply a named camera preset relative to the vehicle.
     * @param {string} name
     */
    applyCameraPreset(name) {
        if (!this.vehicle) return;

        const chassisBody = this.vehicle.getChassisBody();
        const position = new THREE.Vector3(
            chassisBody.position.x,
            chassisBody.position.y,
            chassisBody.position.z
        );
        const quaternion = new THREE.Quaternion(
            chassisBody.quaternion.x,
            chassisBody.quaternion.y,
            chassisBody.quaternion.z,
            chassisBody.quaternion.w
        );

        CameraPresets[name].apply(this.scene.camera, position, quaternion);
    }

    /** Main simulation loop. */
    loop() {
        if (this.isDisposed) return;
        this.animationFrameId = requestAnimationFrame(() => this.loop());

        const dt = Math.min(this.clock.getDelta(), MAX_ACCUMULATED_TIME);
        this.accumulator += dt;

        while (this.accumulator >= FIXED_DT) {
            this.updatePhysics(FIXED_DT);
            this.accumulator -= FIXED_DT;
        }

        this.updateVisuals();
        this.scene.render();
    }

    /**
     * Step physics and vehicle input.
     * @param {number} dt
     */
    updatePhysics(dt) {
        const input = this.input.getInput();

        if (input.reset) {
            this.reset();
        }

        const throttle = input.throttle - input.brake;
        this.vehicle.setThrottle(throttle);
        this.vehicle.setBrake(input.brake);
        this.vehicle.setSteering(input.steer);
        this.vehicle.update(dt);

        this.world.step(dt);
        this.trackAttemptState(input);
        this.recordScenarioIncidents();
    }

    /**
     * Track attempt-level speed and simple control transitions for scoring.
     * @param {{ throttle: number, brake: number, steer: number }} input
     */
    trackAttemptState(input) {
        const speedKmh = this.vehicle?.getCurrentSpeedKmh?.() ?? 0;
        if (isFiniteNumber(speedKmh)) {
            this.currentSpeedKmh = speedKmh;
            this.maxSpeedKmh = Math.max(this.maxSpeedKmh, speedKmh);
        }

        const throttle = input.throttle - input.brake;
        const direction = throttle > 0.05 ? 1 : throttle < -0.05 ? -1 : 0;
        const steerSign = Math.abs(input.steer) > 0.2 ? Math.sign(input.steer) : 0;
        const moving = this.currentSpeedKmh > MOVING_SPEED_KMH;

        if (moving && direction !== 0 && this.lastDirection !== 0 && direction !== this.lastDirection) {
            this.corrections += 1;
        }
        if (moving && steerSign !== 0 && this.lastSteerSign !== 0 && steerSign !== this.lastSteerSign) {
            this.corrections += 1;
        }

        if (
            moving
            && (
                Math.abs(input.steer - this.lastInput.steer) > 1.2
                || Math.abs(input.throttle - this.lastInput.throttle) > 1.2
                || Math.abs(input.brake - this.lastInput.brake) > 1.2
            )
        ) {
            this.harshInputCount += 1;
        }

        if (direction !== 0) this.lastDirection = direction;
        if (steerSign !== 0) this.lastSteerSign = steerSign;
        this.lastInput = {
            throttle: input.throttle,
            brake: input.brake,
            steer: input.steer,
        };
    }

    /** @returns {{ x: number, z: number, yaw: number }} */
    getFinalPose() {
        const body = this.vehicle?.getChassisBody?.();
        if (!body) {
            return { x: NaN, z: NaN, yaw: NaN };
        }

        const quaternion = new THREE.Quaternion(
            body.quaternion.x,
            body.quaternion.y,
            body.quaternion.z,
            body.quaternion.w
        );
        const yaw = normalizeAngle(new THREE.Euler().setFromQuaternion(quaternion, 'YXZ').y);
        const finalPose = {
            x: body.position.x,
            z: body.position.z,
            yaw: physicsYawToLessonYaw(yaw),
        };

        if (!isFiniteNumber(finalPose.x) || !isFiniteNumber(finalPose.z) || !isFiniteNumber(finalPose.yaw)) {
            return { x: NaN, z: NaN, yaw: NaN };
        }

        return finalPose;
    }

    /**
     * Derive plain alignment metrics from the current pose and lesson geometry.
     * @param {object} lesson
     * @param {{ x: number, z: number, yaw: number }} finalPose
     * @returns {object}
     */
    getAlignmentSnapshot(lesson, finalPose) {
        const goalZone = lesson?.scenario?.goalZone;
        const alignment = lesson?.scoringRubric?.alignment;
        if (!goalZone?.center || !alignment) return {};

        const snapshot = {};
        const local = localPoseInGoalZone(finalPose, goalZone);

        if (alignment.bayCentering) {
            snapshot.bayLateralOffset = local.x;
        }
        if (alignment.gapCentering) {
            snapshot.gapLongitudinalOffset = local.z;
        }
        if (alignment.angleHeadingMatch) {
            snapshot.angleHeadingError = headingDifference(finalPose.yaw, goalZone.center.yaw);
        }
        if (alignment.parallelHeading) {
            snapshot.parallelHeadingError = headingDifference(finalPose.yaw, goalZone.center.yaw);
        }
        if (alignment.curbDistance) {
            const curbLine = findScenarioLine(lesson, text => text.includes('curb'));
            const centerDistance = distancePointToSegment(finalPose, curbLine?.from, curbLine?.to);
            if (isFiniteNumber(centerDistance)) {
                snapshot.curbDistance = Math.max(0, centerDistance - VEHICLE_HALF_WIDTH);
            }
        }
        if (alignment.frontBoundaryClearance) {
            const frontLine = findScenarioLine(lesson, text => text.includes('front'));
            const centerDistance = distancePointToSegment(finalPose, frontLine?.from, frontLine?.to);
            if (isFiniteNumber(centerDistance)) {
                snapshot.frontBoundaryClearance = centerDistance - VEHICLE_HALF_LENGTH;
            }
        }
        if (alignment.rearBoundaryClearance) {
            const rearLine = findScenarioLine(lesson, text => text.includes('rear') || text.includes('back'));
            const centerDistance = distancePointToSegment(finalPose, rearLine?.from, rearLine?.to);
            if (isFiniteNumber(centerDistance)) {
                snapshot.rearBoundaryClearance = centerDistance - VEHICLE_HALF_LENGTH;
            }
        }

        return snapshot;
    }

    /**
     * Detect lightweight scenario incidents from the current pose.
     * @param {object} lesson
     * @param {{ x: number, z: number, yaw: number }} finalPose
     * @returns {{ contacts: object[], boundaryCrossings: object[] }}
     */
    getScenarioIncidents(lesson, finalPose) {
        const contacts = [];
        const boundaryCrossings = [];

        if (!isFiniteNumber(finalPose?.x) || !isFiniteNumber(finalPose?.z) || !isFiniteNumber(finalPose?.yaw)) {
            return { contacts, boundaryCrossings };
        }

        for (const boundary of lesson?.scenario?.boundaries ?? []) {
            const clearance = lineVehicleClearance(finalPose, boundary);
            if (!isFiniteNumber(clearance) || clearance > INCIDENT_EPSILON) continue;

            const incident = {
                boundaryId: boundary.id,
                targetId: boundary.id,
                targetType: boundary.type,
                targetRole: boundary.role,
                clearance,
            };

            if (scenarioItemText(boundary).includes('curb')) {
                contacts.push({ ...incident, type: 'curb' });
            } else {
                boundaryCrossings.push(incident);
            }
        }

        for (const obstacle of lesson?.scenario?.obstacles ?? []) {
            const contact = obstacleFootprintContact(finalPose, obstacle);
            if (contact) {
                contacts.push(contact);
            }
        }

        return { contacts, boundaryCrossings };
    }

    /** Accumulate serious scenario incidents observed during the current attempt. */
    recordScenarioIncidents(lesson = LESSONS[this.mode], finalPose = this.getFinalPose()) {
        const incidents = this.getScenarioIncidents(lesson, finalPose);
        this.accumulatedIncidents = {
            contacts: mergeIncidents(this.accumulatedIncidents?.contacts, incidents.contacts),
            boundaryCrossings: mergeIncidents(
                this.accumulatedIncidents?.boundaryCrossings,
                incidents.boundaryCrossings
            ),
        };
        return incidents;
    }

    /**
     * Build a plain scorer attempt from the current physics state.
     * @param {object} [lesson]
     * @returns {object}
     */
    getAttemptSnapshot(lesson = LESSONS[this.mode]) {
        const finalPose = this.getFinalPose();
        const incidents = this.getScenarioIncidents(lesson, finalPose);
        const contacts = mergeIncidents(this.accumulatedIncidents?.contacts, incidents.contacts);
        const boundaryCrossings = mergeIncidents(
            this.accumulatedIncidents?.boundaryCrossings,
            incidents.boundaryCrossings
        );

        return {
            finalPose,
            ...this.getAlignmentSnapshot(lesson, finalPose),
            maxSpeedKmh: this.maxSpeedKmh,
            harshInputCount: this.harshInputCount,
            corrections: this.corrections,
            contacts,
            boundaryCrossings,
            observationChecks: this.getObservationChecks(lesson),
        };
    }

    /**
     * Move the vehicle to a deterministic pose for narrow browser tests.
     * @param {{ x: number, z: number, yaw: number, y?: number }} pose
     */
    setVehiclePoseForTest(pose) {
        const body = this.vehicle?.getChassisBody?.();
        if (!body) return;

        body.position.set(
            isFiniteNumber(pose?.x) ? pose.x : body.position.x,
            isFiniteNumber(pose?.y) ? pose.y : body.position.y,
            isFiniteNumber(pose?.z) ? pose.z : body.position.z
        );
        if (isFiniteNumber(pose?.yaw)) {
            body.quaternion.setFromEuler(0, lessonYawToPhysicsYaw(pose.yaw), 0);
        }
        body.velocity.set(0, 0, 0);
        body.angularVelocity.set(0, 0, 0);
        body.wakeUp();
        this.vehicle?.getVehicle?.()?.updateVehicle?.(0);
        this.updateVisuals();
        this.recordScenarioIncidents();
    }

    /** Sync the visual mesh and camera to the physics state. */
    updateVisuals() {
        const chassisBody = this.vehicle.getChassisBody();
        const vehicle = this.vehicle.getVehicle();

        this.carMesh.update(chassisBody, vehicle);

        const horizontalSpeedKmh = Math.hypot(chassisBody.velocity.x, chassisBody.velocity.z) * 3.6;
        if (horizontalSpeedKmh > TRAIL_SAMPLE_MIN_HORIZONTAL_SPEED_KMH) {
            this.trailManager.sample({
                fl: vehicle.wheelInfos[0].worldTransform.position,
                fr: vehicle.wheelInfos[1].worldTransform.position,
                rl: vehicle.wheelInfos[2].worldTransform.position,
                rr: vehicle.wheelInfos[3].worldTransform.position,
            });
            this.trailManager.updateGeometry();
        }

        this.applyCameraPreset(this.cameraName);
    }

    /**
     * Dispose of all owned resources: cancel the animation loop, remove event
     * listeners, remove the canvas, dispose the renderer, and tear down the
     * physics world.
     */
    dispose() {
        this.isDisposed = true;

        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }

        this.input?.destroy();
        window.removeEventListener('resize', this._onResize);

        this.trailManager?.dispose();

        if (this.vehicle) {
            const vehicle = this.vehicle.getVehicle();
            const world = this.world?.getWorld();
            if (vehicle && world && typeof vehicle.removeFromWorld === 'function') {
                try {
                    vehicle.removeFromWorld(world);
                } catch (error) {
                    console.warn('Failed to remove vehicle from physics world:', error);
                }
            }
            this.vehicle = null;
        }

        this.scene?.dispose();
        this.world?.clear();

        this.input = null;
        this.scene = null;
        this.world = null;
        this.carMesh = null;
    }
}

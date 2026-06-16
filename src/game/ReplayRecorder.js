// Fixed-timestep replay recorder.
// Records chassis transform, wheel rotations, and steering at a fixed interval
// so playback is deterministic and memory usage is bounded.

export const REPLAY_DT = 1 / 60;
export const MAX_REPLAY_DURATION = 60;
export const MAX_REPLAY_SNAPSHOTS = MAX_REPLAY_DURATION / REPLAY_DT; // 3600

export class ReplayRecorder {
    constructor() {
        this.snapshots = [];
        this._recording = false;
        this.time = 0;
    }

    start() {
        this._recording = true;
        this.time = 0;
    }

    stop() {
        this._recording = false;
    }

    clear() {
        this._recording = false;
        this.time = 0;
        this.snapshots = [];
    }

    getRecording() {
        return this.snapshots;
    }

    isRecording() {
        return this._recording;
    }

    record(chassisBody, vehicle, dt) {
        if (!this._recording) return;

        this.time += dt;

        // Only capture at the fixed replay timestep.
        const expectedCount = Math.floor(this.time / REPLAY_DT);
        if (this.snapshots.length >= expectedCount) return;

        const wheelRotations = [];
        const wheelPositions = [];
        const wheelQuaternions = [];
        const wheelInfos = vehicle.wheelInfos;
        for (let i = 0; i < wheelInfos.length; i++) {
            const info = wheelInfos[i];
            const transform = info.worldTransform;
            wheelRotations.push(info.rotationValue || 0);
            wheelPositions.push({
                x: transform.position.x,
                y: transform.position.y,
                z: transform.position.z,
            });
            wheelQuaternions.push({
                x: transform.quaternion.x,
                y: transform.quaternion.y,
                z: transform.quaternion.z,
                w: transform.quaternion.w,
            });
        }

        const snapshot = {
            t: this.time,
            position: {
                x: chassisBody.position.x,
                y: chassisBody.position.y,
                z: chassisBody.position.z,
            },
            quaternion: {
                x: chassisBody.quaternion.x,
                y: chassisBody.quaternion.y,
                z: chassisBody.quaternion.z,
                w: chassisBody.quaternion.w,
            },
            wheelRotations,
            wheelPositions,
            wheelQuaternions,
            steering: vehicle.currentSteer !== undefined ? vehicle.currentSteer : 0,
        };

        this.snapshots.push(snapshot);

        // Bound memory by dropping oldest frames when the buffer is full.
        if (this.snapshots.length > MAX_REPLAY_SNAPSHOTS) {
            this.snapshots.shift();
        }
    }
}

import * as THREE from 'three';

// Smooth cinematic camera offset used during replay.
// Positioned behind, above, and to the side of the car for a dramatic view.
const CINEMATIC_OFFSET = new THREE.Vector3(-9, 6, 7);

export class ReplayPlayer {
    constructor(scene, ghostCarModel) {
        this.scene = scene;
        this.ghostCarModel = ghostCarModel;
        this.recording = [];
        this.playing = false;
        this.finished = false;
        this.currentTime = 0;
        this.duration = 0;
    }

    play(recording) {
        if (!recording || recording.length === 0) {
            this.stop();
            return;
        }
        this.recording = recording;
        this.duration = recording[recording.length - 1].t;
        this.currentTime = 0;
        this.playing = true;
        this.finished = false;
    }

    pause() {
        this.playing = false;
    }

    resume() {
        if (this.recording.length === 0 || this.finished) return;
        this.playing = true;
    }

    stop() {
        this.playing = false;
        this.finished = false;
        this.currentTime = 0;
    }

    seek(time) {
        if (this.recording.length === 0) return;
        this.currentTime = Math.max(0, Math.min(time, this.duration));
        this.finished = this.currentTime >= this.duration;
    }

    isPlaying() {
        return this.playing;
    }

    update(dt) {
        if (!this.playing || this.recording.length === 0) return;

        this.currentTime += dt;
        if (this.currentTime >= this.duration) {
            this.currentTime = this.duration;
            this.playing = false;
            this.finished = true;
        }

        const snapshot = this._interpolateSnapshot(this.currentTime);
        this._updateGhost(snapshot);
        this._updateCamera(snapshot);
    }

    _interpolateSnapshot(time) {
        const snaps = this.recording;
        if (snaps.length === 1 || time <= snaps[0].t) {
            return snaps[0];
        }
        if (time >= snaps[snaps.length - 1].t) {
            return snaps[snaps.length - 1];
        }

        let nextIndex = 1;
        while (nextIndex < snaps.length && snaps[nextIndex].t < time) {
            nextIndex += 1;
        }
        const prev = snaps[nextIndex - 1];
        const next = snaps[nextIndex];
        const alpha = (time - prev.t) / (next.t - prev.t);

        const lerp = (a, b, t) => a + (b - a) * t;

        const position = {
            x: lerp(prev.position.x, next.position.x, alpha),
            y: lerp(prev.position.y, next.position.y, alpha),
            z: lerp(prev.position.z, next.position.z, alpha),
        };

        const prevQ = new THREE.Quaternion(
            prev.quaternion.x,
            prev.quaternion.y,
            prev.quaternion.z,
            prev.quaternion.w
        );
        const nextQ = new THREE.Quaternion(
            next.quaternion.x,
            next.quaternion.y,
            next.quaternion.z,
            next.quaternion.w
        );
        const quaternion = prevQ.clone().slerp(nextQ, alpha);

        const wheelRotations = [];
        for (let i = 0; i < prev.wheelRotations.length; i++) {
            wheelRotations.push(lerp(prev.wheelRotations[i], next.wheelRotations[i], alpha));
        }

        const wheelPositions = [];
        const wheelQuaternions = [];
        for (let i = 0; i < prev.wheelPositions.length; i++) {
            const pPrev = prev.wheelPositions[i];
            const pNext = next.wheelPositions[i];
            wheelPositions.push({
                x: lerp(pPrev.x, pNext.x, alpha),
                y: lerp(pPrev.y, pNext.y, alpha),
                z: lerp(pPrev.z, pNext.z, alpha),
            });

            const qPrev = new THREE.Quaternion(
                prev.wheelQuaternions[i].x,
                prev.wheelQuaternions[i].y,
                prev.wheelQuaternions[i].z,
                prev.wheelQuaternions[i].w
            );
            const qNext = new THREE.Quaternion(
                next.wheelQuaternions[i].x,
                next.wheelQuaternions[i].y,
                next.wheelQuaternions[i].z,
                next.wheelQuaternions[i].w
            );
            wheelQuaternions.push(qPrev.clone().slerp(qNext, alpha));
        }

        return {
            t: time,
            position,
            quaternion: {
                x: quaternion.x,
                y: quaternion.y,
                z: quaternion.z,
                w: quaternion.w,
            },
            wheelRotations,
            wheelPositions,
            wheelQuaternions,
            steering: lerp(prev.steering, next.steering, alpha),
        };
    }

    _updateGhost(snapshot) {
        if (!this.ghostCarModel) return;

        const fakeChassis = {
            position: snapshot.position,
            quaternion: snapshot.quaternion,
        };

        const wheelInfos = [];
        for (let i = 0; i < snapshot.wheelPositions.length; i++) {
            wheelInfos.push({
                worldTransform: {
                    position: snapshot.wheelPositions[i],
                    quaternion: snapshot.wheelQuaternions[i],
                },
            });
        }
        const fakeVehicle = { wheelInfos };

        this.ghostCarModel.update(fakeChassis, fakeVehicle);
    }

    _updateCamera(snapshot) {
        if (!this.scene) return;

        const position = new THREE.Vector3(
            snapshot.position.x,
            snapshot.position.y,
            snapshot.position.z
        );
        const quaternion = new THREE.Quaternion(
            snapshot.quaternion.x,
            snapshot.quaternion.y,
            snapshot.quaternion.z,
            snapshot.quaternion.w
        );

        const offset = CINEMATIC_OFFSET.clone().applyQuaternion(quaternion);
        const cameraPos = position.clone().add(offset);

        this.scene.camera.position.copy(cameraPos);
        this.scene.camera.lookAt(position);
    }
}

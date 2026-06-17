import * as CANNON from 'cannon-es';

const PHASE_DWELL_SECONDS = 0.5;

const PHASE_DEFINITIONS = {
    parallel: [
        { id: 'align' },
        { id: 'reverse_turn' },
        { id: 'straighten' },
        { id: 'center' },
    ],
    perpendicular: [
        { id: 'align' },
        { id: 'forward_turn' },
        { id: 'center' },
    ],
};

const HINTS = {
    parallel: {
        align: '<b>1. Align</b> — pull up alongside the target space, bumper-to-bumper with the reference car.',
        reverse_turn: '<b>2. Reverse turn</b> — steer fully and back up until the car reaches about 45°.',
        straighten: '<b>3. Straighten</b> — center the steering and continue reversing into the spot.',
        center: '<b>4. Center</b> — make small adjustments to settle centered in the space.',
    },
    perpendicular: {
        align: '<b>1. Align</b> — position next to the target spot, leaving about a meter from the curb.',
        forward_turn: '<b>2. Forward turn</b> — steer fully and pull forward into the space.',
        center: '<b>3. Center</b> — straighten and stop centered in the spot.',
    },
};

function signedSpeedAlongForward(body) {
    const forward = new CANNON.Vec3(1, 0, 0);
    body.quaternion.vmult(forward, forward);
    return body.velocity.dot(forward);
}

export class GameState {
    constructor(hud = null) {
        this.hud = hud;
        this.mode = 'parallel';
        this.phaseIndex = 0;
        this.startTime = 0;
        this.elapsedSeconds = 0;

        this.attemptStats = {
            collisions: 0,
            reverseSwitches: 0,
            maxSpeed: 0,
            lastSignedSpeed: 0,
        };

        this.score = null;
        this.finished = false;
        this.phaseDwell = 0;

        this._lastTotalCollisions = 0;
    }

    startAttempt(mode) {
        this.mode = mode === 'perpendicular' ? 'perpendicular' : 'parallel';
        this.phaseIndex = 0;
        this.startTime = performance.now();
        this.elapsedSeconds = 0;
        this.score = null;
        this.finished = false;
        this.phaseDwell = 0;

        this.attemptStats = {
            collisions: 0,
            reverseSwitches: 0,
            maxSpeed: 0,
            lastSignedSpeed: 0,
        };

        this._lastTotalCollisions = 0;

        this._syncHud();
    }

    recordReverseSwitch() {
        this.attemptStats.reverseSwitches += 1;
    }

    recordCollision() {
        this.attemptStats.collisions += 1;
    }

    update(judge, input, dt) {
        if (!judge) return;

        this.elapsedSeconds += dt;

        this._updateStats(judge, input, dt);
        this._updatePhase(judge, input, dt);
        this._syncHud();
    }

    _updateStats(judge, input, dt) {
        const body = judge.vehicle.getChassisBody();
        const signedSpeed = signedSpeedAlongForward(body);
        const absSpeed = Math.abs(signedSpeed);

        if (absSpeed > this.attemptStats.maxSpeed) {
            this.attemptStats.maxSpeed = absSpeed;
        }

        // Count a reverse switch when the sign of the longitudinal speed changes
        // across a small deadband, avoiding noise at standstill.
        const prev = this.attemptStats.lastSignedSpeed;
        if (Math.abs(prev) > 0.3 && Math.abs(signedSpeed) > 0.3) {
            if ((prev > 0 && signedSpeed < 0) || (prev < 0 && signedSpeed > 0)) {
                this.recordReverseSwitch();
            }
        }
        this.attemptStats.lastSignedSpeed = signedSpeed;

        // Track collisions from the judge so the total count survives the collision window.
        const totalCollisions = judge.getTotalCollisions ? judge.getTotalCollisions() : 0;
        if (totalCollisions > this._lastTotalCollisions) {
            this.attemptStats.collisions = totalCollisions;
            this._lastTotalCollisions = totalCollisions;
        }
    }

    _updatePhase(judge, input, dt) {
        const phases = PHASE_DEFINITIONS[this.mode];
        if (!phases || this.phaseIndex >= phases.length - 1) return;

        // Find the furthest phase whose condition is currently satisfied.
        // This lets the tutorial catch up when the player skips ahead, while
        // still requiring a dwell so hints do not flicker at boundaries.
        let targetIndex = this.phaseIndex;
        for (let i = this.phaseIndex; i < phases.length; i++) {
            if (this._checkPhaseCondition(phases[i].id, judge, input)) {
                targetIndex = i;
            }
        }

        if (targetIndex > this.phaseIndex) {
            this.phaseDwell += dt;
            if (this.phaseDwell >= PHASE_DWELL_SECONDS) {
                this.phaseIndex = targetIndex;
                this.phaseDwell = 0;
            }
        } else {
            this.phaseDwell = 0;
        }
    }

    _checkPhaseCondition(phaseId, judge, input) {
        const body = judge.vehicle.getChassisBody();
        const signedSpeed = signedSpeedAlongForward(body);
        const steer = input ? input.steer : 0;

        switch (phaseId) {
            case 'align':
                return judge.getDistanceToTarget() < 6.0 && !judge.isInTargetZone;

            case 'reverse_turn':
                return (
                    judge.getDistanceToTarget() < 5.0 &&
                    signedSpeed < -0.5 &&
                    Math.abs(steer) > 0.2
                );

            case 'forward_turn':
                return (
                    judge.getDistanceToTarget() < 5.0 &&
                    signedSpeed > 0.5 &&
                    Math.abs(steer) > 0.2
                );

            case 'straighten':
                return (
                    judge.getDistanceToTarget() < 3.0 &&
                    judge.getAngleError() < 0.5
                );

            case 'center':
                return judge.isInTargetZone && judge.isSpeedNearZero;

            default:
                return false;
        }
    }

    finishAttempt(judge) {
        if (this.finished) return;
        this.finished = true;

        const elapsed = this.elapsedSeconds;
        const distance = judge.getDistanceToTarget();
        const angle = judge.getAngleError();
        const reverseSwitches = this.attemptStats.reverseSwitches;
        const collisions = this.attemptStats.collisions;

        const base = 1000;
        const timePenalty = -(elapsed * 5);
        const distancePenalty = -(distance * 100);
        const anglePenalty = -(angle * 200);
        const correctionPenalty = -(reverseSwitches * 25);
        const collisionPenalty = collisions > 0 ? -500 : 0;

        let score = base + timePenalty + distancePenalty + anglePenalty + correctionPenalty + collisionPenalty;
        score = Math.max(0, Math.round(score));
        this.score = score;

        this._syncHud();
    }

    getCurrentPhase() {
        const phases = PHASE_DEFINITIONS[this.mode];
        if (!phases || this.phaseIndex >= phases.length) return null;
        return phases[this.phaseIndex];
    }

    getHint() {
        const phase = this.getCurrentPhase();
        if (!phase) return '';
        return HINTS[this.mode][phase.id] || '';
    }

    _syncHud() {
        if (!this.hud) return;
        this.hud.setHint(this.getHint());
        this.hud.setTimer(this.elapsedSeconds);
        if (this.score !== null) {
            this.hud.setScore(this.score);
            this.hud.showScorePanel(true);
        } else {
            this.hud.showScorePanel(false);
        }
    }
}

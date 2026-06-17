import { poseToSvgTransform } from './svgUtils.js';
import { computeKinematicPath, isReverseSegment, yawDifference } from './kinematicPath.js';
import { WHEELBASE, TRACK_WIDTH, computeAckermannSteering } from './ackermannTracks.js';

function clamp(value, min, max) {
    return Math.max(min, Math.min(value, max));
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

function lerpPose(a, b, t) {
    return {
        x: lerp(a.x, b.x, t),
        z: lerp(a.z, b.z, t),
        yaw: lerp(a.yaw, b.yaw, t),
    };
}

function samplePath(path, t) {
    const clampedT = Math.max(0, Math.min(1, t));
    const maxIndex = path.length - 1;
    const rawIndex = clampedT * maxIndex;
    const i0 = Math.floor(rawIndex);
    const i1 = Math.min(i0 + 1, maxIndex);
    const localT = rawIndex - i0;
    return lerpPose(path[i0], path[i1], localT);
}

/**
 * Estimate signed path curvature at parameter t using adjacent path poses.
 * @param {Array<{x:number,z:number,yaw:number}>} path
 * @param {number} t
 * @returns {number}
 */
function computePathCurvature(path, t) {
    const maxIndex = path.length - 1;
    const rawIndex = t * maxIndex;
    const i = Math.min(Math.floor(rawIndex), maxIndex);
    const prev = path[Math.max(0, i - 1)];
    const next = path[Math.min(path.length - 1, i + 1)];
    const ds = Math.hypot(next.x - prev.x, next.z - prev.z);
    if (ds < 1e-6) return 0;
    return yawDifference(next.yaw, prev.yaw) / ds;
}

/**
 * Estimate signed curvature around a phase pose using adjacent lesson phases.
 * @param {Array<{carPose:{x:number,z:number,yaw:number}}>} phases
 * @param {number} index
 * @returns {number}
 */
function computePhaseCurvature(phases, index) {
    const prev = phases[index - 1]?.carPose;
    const next = phases[index + 1]?.carPose;
    if (!prev || !next) return 0;
    const ds = Math.hypot(next.x - prev.x, next.z - prev.z);
    if (ds < 1e-6) return 0;
    return yawDifference(next.yaw, prev.yaw) / ds;
}

/**
 * Animates a cartoon car through the phases of a parking lesson diagram.
 *
 * The animator maintains a single requestAnimationFrame loop at a time:
 * calling play() cancels any existing animation frame before starting a new
 * loop, so repeated play/pause/next actions cannot spawn overlapping loops.
 */
export class DiagramAnimator {
    /**
     * @param {SVGGElement} carGroup - SVG group that represents the car.
     * @param {HTMLElement|null} captionEl - Element that displays the phase caption.
     * @param {HTMLElement|null} phaseListEl - List element used for phase selection.
     * @param {HTMLInputElement|null} scrubberEl - Range input used as a phase scrubber.
     * @param {{ phases: Array<{ id: string, caption: string, carPose: { x: number, z: number, yaw: number } }> }} lesson
     */
    constructor(carGroup, captionEl, phaseListEl, scrubberEl, lesson) {
        this.carGroup = carGroup;
        this.captionEl = captionEl;
        this.phaseListEl = phaseListEl;
        this.scrubberEl = scrubberEl;
        this.lesson = lesson;
        this.phases = lesson.phases ?? [];

        this.phaseIndex = 0;
        this.isPlaying = false;
        this.transitionStartTime = null;
        this.segmentDuration = 900; // ms per phase transition
        this.animationFrameId = null;
        this.isTransitioning = false;

        this.setupPhaseList();
        this.setupScrubber();
        this.setPose(0, false);
    }

    /** Build the clickable phase list in the sidebar. */
    setupPhaseList() {
        if (!this.phaseListEl) return;
        this.phaseListEl.innerHTML = '';

        for (let i = 0; i < this.phases.length; i++) {
            const phase = this.phases[i];
            const item = document.createElement('li');
            item.className = 'cursor-pointer rounded px-2 py-1 hover:bg-white/10 transition-colors';
            item.textContent = phase.caption ?? 'Phase';
            item.dataset.phase = i.toString();
            item.addEventListener('click', () => this.seekToPhase(i));
            this.phaseListEl.appendChild(item);
        }
    }

    /** Configure the range scrubber to match the number of phases. */
    setupScrubber() {
        if (!this.scrubberEl) return;
        this.scrubberEl.min = '0';
        this.scrubberEl.max = Math.max(0, this.phases.length - 1).toString();
        this.scrubberEl.value = '0';
        this.scrubberEl.step = '1';

        this.scrubberEl.addEventListener('input', () => {
            const index = parseInt(this.scrubberEl.value, 10);
            if (!Number.isNaN(index)) {
                this.pause();
                this.setPose(index, false);
            }
        });
    }

    /**
     * Jump directly to a phase without animating.
     * @param {number} index - Phase index.
     * @param {boolean} [animate] - Unused; kept for API compatibility.
     */
    setPose(index, animate = false) {
        const safeIndex = clamp(index, 0, Math.max(0, this.phases.length - 1));
        this.phaseIndex = safeIndex;

        const phase = this.phases[safeIndex];
        if (phase) {
            const curvature = computePhaseCurvature(this.phases, safeIndex);
            this.updateCarTransform(phase.carPose, curvature);
            this.updateCaption(phase.caption);
        }

        this.highlightPhase(safeIndex);
        this.updateScrubber(safeIndex);
    }

    /**
     * Apply a car pose to the SVG car group.
     * @param {{ x: number, z: number, yaw: number }} pose
     * @param {number} [curvature] - Optional signed path curvature for steering the front wheels.
     */
    updateCarTransform(pose, curvature = 0) {
        if (this.carGroup) {
            this.carGroup.setAttribute('transform', poseToSvgTransform(pose));
        }

        this.updateFrontWheels(curvature);
    }

    /**
     * Rotate the cartoon car's front wheels by the Ackermann-correct angles.
     * @param {number} curvature
     */
    updateFrontWheels(curvature) {
        if (!this.carGroup || !this.carGroup.frontWheels) return;

        const steering = computeAckermannSteering(curvature, WHEELBASE, TRACK_WIDTH);
        const leftAngle = -steering.fl * 180 / Math.PI;
        const rightAngle = -steering.fr * 180 / Math.PI;

        // frontWheels order matches the createCartoonCar definition: fl, fr.
        if (this.carGroup.frontWheels[0]) {
            const transform = this.carGroup.frontWheels[0].getAttribute('transform') ?? '';
            const translate = transform.replace(/\s*rotate\([^)]*\)/g, '').trim();
            this.carGroup.frontWheels[0].setAttribute('transform', `${translate} rotate(${leftAngle.toFixed(3)})`);
        }
        if (this.carGroup.frontWheels[1]) {
            const transform = this.carGroup.frontWheels[1].getAttribute('transform') ?? '';
            const translate = transform.replace(/\s*rotate\([^)]*\)/g, '').trim();
            this.carGroup.frontWheels[1].setAttribute('transform', `${translate} rotate(${rightAngle.toFixed(3)})`);
        }
    }

    /**
     * Update the phase caption text.
     * @param {string} [caption]
     */
    updateCaption(caption) {
        if (this.captionEl) {
            this.captionEl.textContent = caption ?? '';
        }
    }

    /** Highlight the active phase in the list. */
    highlightPhase(index) {
        if (!this.phaseListEl) return;

        const items = this.phaseListEl.querySelectorAll('li');
        for (let i = 0; i < items.length; i++) {
            if (i === index) {
                items[i].classList.add('bg-white/20', 'text-white', 'font-semibold');
                items[i].classList.remove('text-gray-300');
            } else {
                items[i].classList.remove('bg-white/20', 'text-white', 'font-semibold');
                items[i].classList.add('text-gray-300');
            }
        }
    }

    /** Sync the scrubber value with the current phase. */
    updateScrubber(index) {
        if (this.scrubberEl) {
            this.scrubberEl.value = index.toString();
        }
    }

    /** Start playing through the phases. Safe to call multiple times. */
    play() {
        if (this.isPlaying || this.phases.length < 2) return;
        this.pause();
        this.isPlaying = true;
        this.transitionStartTime = null;
        this.tick();
    }

    /** Pause playback and cancel any pending animation frame. */
    pause() {
        this.isPlaying = false;
        this.isTransitioning = false;
        this.transitionStartTime = null;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
    }

    /** Stop playback and return to the first phase. */
    rewind() {
        this.pause();
        this.setPose(0, false);
    }

    /** Move to the next phase with a short animation. */
    nextPhase() {
        if (this.isTransitioning) return;
        this.pause();
        if (this.phaseIndex < this.phases.length - 1) {
            this.animateToPhase(this.phaseIndex + 1);
        }
    }

    /** Move to the previous phase with a short animation. */
    prevPhase() {
        if (this.isTransitioning) return;
        this.pause();
        if (this.phaseIndex > 0) {
            this.animateToPhase(this.phaseIndex - 1);
        }
    }

    /**
     * Jump directly to a phase.
     * @param {number} index
     */
    seekToPhase(index) {
        if (this.isTransitioning) return;
        const safeIndex = clamp(index, 0, Math.max(0, this.phases.length - 1));
        this.pause();
        this.setPose(safeIndex, false);
    }

    /**
     * Animate from the current phase to a target phase.
     * Only one transition loop can run at a time.
     * @param {number} targetIndex
     */
    animateToPhase(targetIndex) {
        if (this.isTransitioning) return;
        this.isTransitioning = true;

        const startIndex = this.phaseIndex;
        const startPose = this.phases[startIndex]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        const targetPose = this.phases[targetIndex]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        const startTime = performance.now();
        const path = computeKinematicPath(startPose, targetPose, 24);
        const isReverse = isReverseSegment(startPose, targetPose);

        // Update phase state immediately so captions and scrubber reflect the user action.
        this.phaseIndex = targetIndex;
        this.updateCaption(this.phases[targetIndex]?.caption);
        this.highlightPhase(targetIndex);
        this.updateScrubber(targetIndex);

        const step = (now) => {
            const elapsed = now - startTime;
            const t = Math.min(elapsed / this.segmentDuration, 1);
            const pose = samplePath(path, t);
            const curvature = computePathCurvature(path, t);
            this.updateCarTransform(pose, isReverse ? -curvature : curvature);

            if (t < 1) {
                this.animationFrameId = requestAnimationFrame(step);
            } else {
                this.isTransitioning = false;
                this.animationFrameId = null;
            }
        };

        this.animationFrameId = requestAnimationFrame(step);
    }

    /** Internal animation loop used during playback. */
    tick() {
        if (!this.isPlaying) return;

        const now = performance.now();
        if (this.transitionStartTime === null) {
            this.transitionStartTime = now;
        }

        const elapsed = now - this.transitionStartTime;
        const t = Math.min(elapsed / this.segmentDuration, 1);

        if (this.phaseIndex < this.phases.length - 1) {
            const startPose = this.phases[this.phaseIndex].carPose;
            const targetPose = this.phases[this.phaseIndex + 1].carPose;
            const path = computeKinematicPath(startPose, targetPose, 24);
            const isReverse = isReverseSegment(startPose, targetPose);
            const pose = samplePath(path, t);
            const curvature = computePathCurvature(path, t);
            this.updateCarTransform(pose, isReverse ? -curvature : curvature);

            if (t >= 1) {
                this.phaseIndex += 1;
                this.updateCaption(this.phases[this.phaseIndex].caption);
                this.highlightPhase(this.phaseIndex);
                this.updateScrubber(this.phaseIndex);
                this.transitionStartTime = now;

                if (this.phaseIndex >= this.phases.length - 1) {
                    this.pause();
                    return;
                }
            }
        } else {
            this.pause();
            return;
        }

        this.animationFrameId = requestAnimationFrame(() => this.tick());
    }
}

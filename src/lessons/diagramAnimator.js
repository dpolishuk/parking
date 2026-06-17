function poseToSvgTransform(pose) {
    const x = pose.x;
    const y = -pose.z;
    const angle = -(pose.yaw * 180) / Math.PI;
    return `translate(${x.toFixed(3)}, ${y.toFixed(3)}) rotate(${angle.toFixed(3)})`;
}

function clamp(value, min, max) {
    return Math.max(min, Math.min(max, value));
}

function lerp(a, b, t) {
    return a + (b - a) * t;
}

export class DiagramAnimator {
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

    setPose(index, animate = false) {
        const safeIndex = clamp(index, 0, Math.max(0, this.phases.length - 1));
        this.phaseIndex = safeIndex;

        const phase = this.phases[safeIndex];
        if (phase) {
            this.updateCarTransform(phase.carPose);
            this.updateCaption(phase.caption);
        }

        this.highlightPhase(safeIndex);
        this.updateScrubber(safeIndex);
    }

    updateCarTransform(pose) {
        if (this.carGroup) {
            this.carGroup.setAttribute('transform', poseToSvgTransform(pose));
        }
    }

    updateCaption(caption) {
        if (this.captionEl) {
            this.captionEl.textContent = caption ?? '';
        }
    }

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

    updateScrubber(index) {
        if (this.scrubberEl) {
            this.scrubberEl.value = index.toString();
        }
    }

    play() {
        if (this.isPlaying || this.phases.length < 2) return;
        this.isPlaying = true;
        this.transitionStartTime = null;
        this.tick();
    }

    pause() {
        this.isPlaying = false;
        this.transitionStartTime = null;
        if (this.animationFrameId) {
            cancelAnimationFrame(this.animationFrameId);
            this.animationFrameId = null;
        }
    }

    rewind() {
        this.pause();
        this.setPose(0, false);
    }

    nextPhase() {
        if (this.isTransitioning) return;
        this.pause();
        if (this.phaseIndex < this.phases.length - 1) {
            this.animateToPhase(this.phaseIndex + 1);
        }
    }

    prevPhase() {
        if (this.isTransitioning) return;
        this.pause();
        if (this.phaseIndex > 0) {
            this.animateToPhase(this.phaseIndex - 1);
        }
    }

    seekToPhase(index) {
        if (this.isTransitioning) return;
        const safeIndex = clamp(index, 0, Math.max(0, this.phases.length - 1));
        this.pause();
        this.setPose(safeIndex, false);
    }

    animateToPhase(targetIndex) {
        if (this.isTransitioning) return;
        this.isTransitioning = true;

        const startIndex = this.phaseIndex;
        const startPose = this.phases[startIndex]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        const targetPose = this.phases[targetIndex]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        const startTime = performance.now();

        // Update phase state immediately so captions and scrubber reflect the user action.
        this.phaseIndex = targetIndex;
        this.updateCaption(this.phases[targetIndex]?.caption);
        this.highlightPhase(targetIndex);
        this.updateScrubber(targetIndex);

        const step = (now) => {
            const elapsed = now - startTime;
            const t = Math.min(elapsed / this.segmentDuration, 1);

            const pose = {
                x: lerp(startPose.x, targetPose.x, t),
                z: lerp(startPose.z, targetPose.z, t),
                yaw: lerp(startPose.yaw, targetPose.yaw, t),
            };
            this.updateCarTransform(pose);

            if (t < 1) {
                requestAnimationFrame(step);
            } else {
                this.isTransitioning = false;
            }
        };

        requestAnimationFrame(step);
    }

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

            const pose = {
                x: lerp(startPose.x, targetPose.x, t),
                z: lerp(startPose.z, targetPose.z, t),
                yaw: lerp(startPose.yaw, targetPose.yaw, t),
            };
            this.updateCarTransform(pose);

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

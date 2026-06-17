import { LESSONS } from './lessonData.js';
import { DiagramRenderer } from './diagramRenderer.js';
import { DiagramAnimator } from './diagramAnimator.js';
import { PracticeScene } from './PracticeScene.js';
import { computeKinematicPath } from './kinematicPath.js';
import { WHEELBASE, TRACK_WIDTH } from '../vehicleConfig.js';
import {
    computeWheelPositions,
    computeAckermannSteering,
    computeWheelTracks,
} from './ackermannTracks.js';
import { TireTrailManager } from './TireTrailManager.js';

/**
 * Main application controller for the parking lessons page.
 *
 * LessonsApp wires together the lesson selector, SVG diagram renderer,
 * diagram animator, and the interactive practice scene. It exposes a narrow
 * test API on window.__lessonsAppTestApi so tests can inspect internal state
 * without reaching into the full application object.
 */
export class LessonsApp {
    constructor() {
        this.diagramContainer = document.getElementById('diagram-container');
        this.practiceContainer = document.getElementById('practice-container');
        this.titleEl = document.getElementById('lesson-title');
        this.captionEl = document.getElementById('lesson-caption');
        this.phaseListEl = document.getElementById('phase-list');
        this.selectorEl = document.getElementById('case-selector');
        this.activeCase = null;
        this.renderer = null;
        this.animator = null;
        this.practiceScene = null;

        this.playButton = document.querySelector('[data-testid="play-button"]');
        this.pauseButton = document.querySelector('[data-testid="pause-button"]');
        this.rewindButton = document.querySelector('[data-testid="rewind-button"]');
        this.previousButton = document.querySelector('[data-testid="previous-button"]');
        this.nextButton = document.querySelector('[data-testid="next-button"]');
        this.scrubberEl = document.querySelector('[data-testid="phase-scrubber"]');

        this.cameraTopButton = document.querySelector('[data-testid="camera-top"]');
        this.cameraSideButton = document.querySelector('[data-testid="camera-side"]');
        this.cameraDriverButton = document.querySelector('[data-testid="camera-driver"]');
        this.practiceResetButton = document.querySelector('[data-testid="practice-reset"]');

        this.validateContainers();
        this.renderSelector();
        this.wireControls();
        this.initPracticeScene();
        this.installTestApi();
    }

    /**
     * Fail fast if the page is missing the required diagram or practice
     * containers. This prevents cryptic failures later during rendering.
     */
    validateContainers() {
        if (!this.diagramContainer) {
            throw new Error('Missing required element #diagram-container');
        }
        if (!this.practiceContainer) {
            throw new Error('Missing required element #practice-container');
        }
    }

    /**
     * Normalize raw phase data into a safe shape with x, z, yaw defaults.
     * @param {any} phase
     * @returns {{ id: string, caption: string, carPose: { x: number, z: number, yaw: number } }}
     */
    normalizePhase(phase) {
        const normalized = {
            id: phase?.id ?? 'unknown',
            caption: phase?.caption ?? '',
            carPose: { x: 0, z: 0, yaw: 0 },
        };

        if (phase && typeof phase.carPose === 'object' && phase.carPose !== null) {
            normalized.carPose = {
                x: phase.carPose.x ?? 0,
                z: phase.carPose.z ?? 0,
                yaw: phase.carPose.yaw ?? 0,
            };
        }

        if (!phase || !phase.id || !phase.caption || !phase.carPose) {
            console.warn('Malformed phase data; using defaults:', phase);
        }

        return normalized;
    }

    /**
     * Validate that a lesson has at least one phase.
     * @param {any} lesson
     * @param {string} key
     * @returns {boolean}
     */
    isValidLesson(lesson, key) {
        if (!lesson || !Array.isArray(lesson.phases) || lesson.phases.length === 0) {
            console.warn(`Lesson "${key}" has no phases and will be skipped`);
            return false;
        }
        return true;
    }

    /** Render the lesson selector buttons. */
    renderSelector() {
        if (!this.selectorEl) return;

        const keys = Object.keys(LESSONS).filter(key => this.isValidLesson(LESSONS[key], key));

        if (keys.length === 0) {
            this.selectorEl.innerHTML = '<p class="text-gray-400">No lessons available.</p>';
            return;
        }

        this.selectorEl.innerHTML = '';
        for (const key of keys) {
            const lesson = LESSONS[key];
            const button = document.createElement('button');
            button.type = 'button';
            button.className =
                'px-4 py-2 rounded-lg bg-blue-600 hover:bg-blue-500 text-white font-medium transition-colors';
            button.textContent = lesson.title;
            button.dataset.case = key;
            button.addEventListener('click', () => this.selectCase(key));
            this.selectorEl.appendChild(button);
        }
    }

    /** Wire DOM controls to app methods. */
    wireControls() {
        if (this.playButton) {
            this.playButton.addEventListener('click', () => this.animator?.play());
        }
        if (this.pauseButton) {
            this.pauseButton.addEventListener('click', () => this.animator?.pause());
        }
        if (this.rewindButton) {
            this.rewindButton.addEventListener('click', () => this.animator?.rewind());
        }
        if (this.previousButton) {
            this.previousButton.addEventListener('click', () => this.animator?.prevPhase());
        }
        if (this.nextButton) {
            this.nextButton.addEventListener('click', () => this.animator?.nextPhase());
        }

        if (this.cameraTopButton) {
            this.cameraTopButton.addEventListener('click', () => this.practiceScene?.setCamera('topDown'));
        }
        if (this.cameraSideButton) {
            this.cameraSideButton.addEventListener('click', () => this.practiceScene?.setCamera('side'));
        }
        if (this.cameraDriverButton) {
            this.cameraDriverButton.addEventListener('click', () => this.practiceScene?.setCamera('driverPOV'));
        }
        if (this.practiceResetButton) {
            this.practiceResetButton.addEventListener('click', () => this.practiceScene?.reset());
        }
    }

    /** Create the practice scene using the first valid lesson as the default. */
    initPracticeScene() {
        const validKeys = Object.keys(LESSONS).filter(key => this.isValidLesson(LESSONS[key], key));
        const initialMode = validKeys.length > 0 ? validKeys[0] : 'parallel';

        try {
            this.practiceScene = new PracticeScene('practice-container', initialMode);
        } catch (error) {
            console.error('Failed to initialize practice scene:', error);
        }
    }

    /**
     * Select a lesson case and update the diagram and practice scene.
     * @param {string} key
     */
    selectCase(key) {
        if (this.activeCase === key) return;

        const lesson = LESSONS[key];
        if (!lesson) {
            console.warn(`Unknown lesson case: ${key}`);
            return;
        }

        this.activeCase = key;

        if (this.titleEl) {
            this.titleEl.textContent = lesson.title;
        }

        const normalizedPhases = lesson.phases.map(phase => this.normalizePhase(phase));

        this.renderDiagram(key, { ...lesson, phases: normalizedPhases });
        this.practiceScene?.setMode(key);
    }

    /**
     * Render (or re-render) the SVG diagram for the selected lesson.
     * @param {string} key
     * @param {{ title: string, phases: Array<any> }} lesson
     */
    renderDiagram(key, lesson) {
        if (!this.diagramContainer) {
            console.error('Cannot render diagram: missing container');
            return;
        }

        if (this.animator) {
            this.animator.pause();
            this.animator = null;
        }

        this.renderer = new DiagramRenderer(this.diagramContainer, key, lesson);
        const { svg, carGroup } = this.renderer.render() ?? {};

        if (!svg || !carGroup) {
            console.error('Diagram rendering failed');
            return;
        }

        this.animator = new DiagramAnimator(
            carGroup,
            this.captionEl,
            this.phaseListEl,
            this.scrubberEl,
            lesson
        );
    }

    /**
     * Expose a narrow test API. The full LessonsApp object is not published
     * on window to avoid leaking internals to production code.
     */
    installTestApi() {
        window.__lessonsAppTestApi = {
            isReady: () => true,
            getTitle: () => this.titleEl?.textContent ?? '',
            getCaption: () => this.captionEl?.textContent ?? '',
            getPhaseIndex: () => this.animator?.phaseIndex ?? 0,
            getSelectorButtonCount: () => this.selectorEl?.querySelectorAll('button').length ?? 0,
            getScrubberMax: () => parseInt(this.scrubberEl?.max ?? '0', 10),
            selectCase: (key) => this.selectCase(key),
            play: () => this.animator?.play(),
            pause: () => this.animator?.pause(),
            nextPhase: () => this.animator?.nextPhase(),
            previousPhase: () => this.animator?.prevPhase(),
            rewind: () => this.animator?.rewind(),
            getPracticeMode: () => this.practiceScene?.mode ?? null,
            getPracticeStartPose: () => this.practiceScene?.startPose ?? null,
            getPracticeChassisState: () => {
                const body = this.practiceScene?.vehicle?.getChassisBody();
                if (!body) return null;
                return {
                    x: body.position.x,
                    y: body.position.y,
                    z: body.position.z,
                    v: body.velocity.length(),
                };
            },
            setPracticeCamera: (name) => this.practiceScene?.setCamera(name),
            getPracticeCameraName: () => this.practiceScene?.cameraName ?? null,
            resetPracticeCar: () => this.practiceScene?.reset(),
            getPracticeTrailPointCounts: () => this.practiceScene?.trailManager?.getPointCounts() ?? { fl: 0, fr: 0, rl: 0, rr: 0 },
            getPracticeTrailState: () => {
                const manager = this.practiceScene?.trailManager;
                if (!manager) {
                    return {
                        counts: { fl: 0, fr: 0, rl: 0, rr: 0 },
                        drawRanges: { fl: 0, fr: 0, rl: 0, rr: 0 },
                        points: { fl: [], fr: [], rl: [], rr: [] },
                    };
                }
                const counts = manager.getPointCounts();
                const drawRanges = {};
                const points = {};
                for (const key of ['fl', 'fr', 'rl', 'rr']) {
                    drawRanges[key] = manager.lines[key]?.geometry?.drawRange?.count ?? 0;
                    points[key] = manager.buffers[key].map(p => ({ x: p.x, y: p.y, z: p.z }));
                }
                return { counts, drawRanges, points };
            },
            getPracticeInput: () => this.practiceScene?.input?.getInput() ?? { throttle: 0, brake: 0, steer: 0, reset: false },
            runTireTrailManagerTests: () => {
                const results = [];
                const mockScene = {
                    objects: [],
                    add(obj) { this.objects.push(obj); },
                    remove(obj) { this.objects = this.objects.filter(o => o !== obj); },
                };

                // Buffer truncation + finite point checks
                const manager = new TireTrailManager(mockScene, 5);
                for (let i = 0; i < 10; i++) {
                    manager.sample({
                        fl: { x: i, y: 0, z: i },
                        fr: { x: i, y: 0, z: -i },
                        rl: { x: -i, y: 0, z: i },
                        rr: { x: -i, y: 0, z: -i },
                    });
                }
                const counts = manager.getPointCounts();
                results.push({
                    name: 'buffer-truncation',
                    pass: counts.fl === 5 && counts.fr === 5 && counts.rl === 5 && counts.rr === 5,
                    counts,
                });

                // Clear empties buffers and draw range
                manager.clear();
                const cleared = manager.getPointCounts();
                const clearedDrawRange = manager.lines.fl?.geometry?.drawRange?.count ?? -1;
                results.push({
                    name: 'clear',
                    pass: cleared.fl === 0 && cleared.fr === 0 && cleared.rl === 0 && cleared.rr === 0 && clearedDrawRange === 0,
                    cleared,
                    clearedDrawRange,
                });

                // Empty input does not add points or crash
                manager.sample({});
                const empty = manager.getPointCounts();
                results.push({
                    name: 'empty-input',
                    pass: empty.fl === 0 && empty.fr === 0 && empty.rl === 0 && empty.rr === 0,
                    empty,
                });

                // Dispose removes lines and frees resources
                manager.dispose();
                results.push({
                    name: 'dispose',
                    pass: Object.keys(manager.lines).length === 0 && Object.keys(manager.materials).length === 0,
                    lineKeys: Object.keys(manager.lines),
                    materialKeys: Object.keys(manager.materials),
                });

                // Color mapping: front = orange, rear = cyan
                const colorManager = new TireTrailManager(mockScene, 5);
                const flColor = colorManager.materials.fl?.color?.getHex?.();
                const frColor = colorManager.materials.fr?.color?.getHex?.();
                const rlColor = colorManager.materials.rl?.color?.getHex?.();
                const rrColor = colorManager.materials.rr?.color?.getHex?.();
                colorManager.dispose();
                results.push({
                    name: 'axle-colors',
                    pass: flColor === 0xf97316 && frColor === 0xf97316 && rlColor === 0x22d3ee && rrColor === 0x22d3ee,
                    flColor,
                    frColor,
                    rlColor,
                    rrColor,
                });

                return results;
            },
            computeKinematicPath: (start, target, steps) => computeKinematicPath(start, target, steps),
            getWheelbase: () => WHEELBASE,
            getTrackWidth: () => TRACK_WIDTH,
            computeWheelPositions: (pose, wheelbase, trackWidth) => computeWheelPositions(pose, wheelbase, trackWidth),
            computeAckermannSteering: (curvature, wheelbase, trackWidth) => computeAckermannSteering(curvature, wheelbase, trackWidth),
            computeWheelTracks: (poses, wheelbase, trackWidth) => computeWheelTracks(poses, wheelbase, trackWidth),
        };
    }
}

document.addEventListener('DOMContentLoaded', () => {
    new LessonsApp();
});

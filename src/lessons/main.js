import { LESSONS } from './lessonData.js';
import { DiagramRenderer } from './diagramRenderer.js';
import { DiagramAnimator } from './diagramAnimator.js';
import { PracticeScene } from './PracticeScene.js';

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
    }

    validateContainers() {
        if (!this.diagramContainer) {
            console.error('Missing #diagram-container element');
        }
        if (!this.practiceContainer) {
            console.error('Missing #practice-container element');
        }
        if (!this.captionEl) {
            console.error('Missing #lesson-caption element');
        }
        if (!this.phaseListEl) {
            console.error('Missing #phase-list element');
        }
    }

    normalizePhase(phase) {
        const normalized = {
            id: phase?.id ?? 'unknown',
            caption: phase?.caption ?? '',
            carPose: { x: 0, z: 0, yaw: 0 },
            steer: phase?.steer ?? 0,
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

    isValidLesson(lesson, key) {
        if (!lesson || !Array.isArray(lesson.phases) || lesson.phases.length === 0) {
            console.warn(`Lesson "${key}" has no phases and will be skipped`);
            return false;
        }
        return true;
    }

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

    initPracticeScene() {
        const validKeys = Object.keys(LESSONS).filter(key => this.isValidLesson(LESSONS[key], key));
        const initialMode = validKeys.length > 0 ? validKeys[0] : 'parallel';

        try {
            this.practiceScene = new PracticeScene('practice-container', initialMode);
        } catch (error) {
            console.error('Failed to initialize practice scene:', error);
        }
    }

    selectCase(key) {
        if (this.activeCase === key) return;

        const lesson = LESSONS[key];
        if (!lesson) {
            console.warn(`Unknown lesson case: ${key}`);
            return;
        }

        this.activeCase = key;
        console.log('Selected lesson:', key, lesson);

        if (this.titleEl) {
            this.titleEl.textContent = lesson.title;
        }

        const normalizedPhases = lesson.phases.map(phase => this.normalizePhase(phase));
        console.log('Lesson phases:', normalizedPhases);

        this.renderDiagram(key, { ...lesson, phases: normalizedPhases });
        this.practiceScene?.setMode(key);
    }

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
}

document.addEventListener('DOMContentLoaded', () => {
    window.lessonsApp = new LessonsApp();
});

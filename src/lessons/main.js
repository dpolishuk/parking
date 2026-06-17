import { LESSONS } from './lessonData.js';

export class LessonsApp {
    constructor() {
        this.diagramContainer = document.getElementById('diagram-container');
        this.practiceContainer = document.getElementById('practice-container');
        this.titleEl = document.getElementById('lesson-title');
        this.selectorEl = document.getElementById('case-selector');
        this.activeCase = null;

        this.validateContainers();
        this.renderSelector();
    }

    validateContainers() {
        if (!this.diagramContainer) {
            console.error('Missing #diagram-container element');
        }
        if (!this.practiceContainer) {
            console.error('Missing #practice-container element');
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
    }
}

document.addEventListener('DOMContentLoaded', () => {
    window.lessonsApp = new LessonsApp();
});

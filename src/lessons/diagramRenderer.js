import { poseToSvgTransform } from './svgUtils.js';
import { computeKinematicPath } from './kinematicPath.js';
import {
    WHEELBASE,
    TRACK_WIDTH,
    computeWheelTracks,
} from './ackermannTracks.js';

const SVG_NS = 'http://www.w3.org/2000/svg';

function createSvgElement(tag, attrs = {}) {
    const el = document.createElementNS(SVG_NS, tag);
    for (const [key, value] of Object.entries(attrs)) {
        el.setAttribute(key, value);
    }
    return el;
}

function isFiniteNumber(value) {
    return Number.isFinite(value);
}

function svgNumber(value) {
    return value.toFixed(3);
}

function hasFinitePoint(point) {
    return isFiniteNumber(point?.x) && isFiniteNumber(point?.z);
}

function normalizePose(pose) {
    if (!hasFinitePoint(pose)) return null;

    return {
        x: pose.x,
        z: pose.z,
        yaw: isFiniteNumber(pose.yaw) ? pose.yaw : 0,
    };
}

/**
 * Concatenate the kinematic path segments of a lesson into one continuous
 * pose sequence. The shared phase pose between consecutive segments is only
 * included once.
 *
 * @param {{ phases: Array<{ carPose: { x: number, z: number, yaw: number } }> }} lesson
 * @returns {Array<{ x: number, z: number, yaw: number }>}
 */
function computeLessonPoses(lesson) {
    const phases = lesson.phases;
    if (phases.length < 2) return phases.map(p => p.carPose);

    const poses = [];
    for (let i = 0; i < phases.length - 1; i++) {
        const segment = computeKinematicPath(phases[i].carPose, phases[i + 1].carPose, 20);
        if (i === 0) {
            poses.push(...segment);
        } else {
            // Skip the first pose because it equals the last pose of the previous segment.
            poses.push(...segment.slice(1));
        }
    }
    return poses;
}

/**
 * Estimate signed path curvature at a pose index using its neighbours.
 * Positive curvature means a left turn (clockwise in our (x, z) convention).
 *
 * @param {Array<{ x: number, z: number, yaw: number }>} poses
 * @param {number} index
 * @returns {number}
 */
function computePoseCurvature(poses, index) {
    const prev = poses[index - 1];
    const next = poses[index + 1];
    if (!prev || !next) return 0;

    const ds = Math.hypot(next.x - prev.x, next.z - prev.z);
    if (ds < 1e-6) return 0;

    const deltaYaw = yawDifference(next.yaw, prev.yaw);
    return deltaYaw / ds;
}

/**
 * Renders the SVG diagram for a parking lesson, including road markings,
 * the ideal path, reference cars, wheel tracks, and the animated cartoon car.
 */
export class DiagramRenderer {
    constructor(container, lessonKey, lesson) {
        this.container = container;
        this.lessonKey = lessonKey;
        this.lesson = lesson;
        this.svg = null;
        this.carGroup = null;
    }

    render() {
        if (!this.container) {
            console.error('DiagramRenderer: missing container');
            return null;
        }

        this.container.innerHTML = '';

        const svg = createSvgElement('svg', {
            width: '100%',
            height: '100%',
            viewBox: '-8 -12 16 18',
            preserveAspectRatio: 'xMidYMid meet',
            'data-testid': 'lesson-diagram',
        });
        this.svg = svg;

        // Background road surface
        svg.appendChild(createSvgElement('rect', {
            x: '-8', y: '-12', width: '16', height: '18', fill: '#2a2a2a', rx: '0.5',
        }));

        // Road markings
        this.renderRoadMarkings(svg);

        // Scenario geometry from the lesson data.
        this.renderScenarioOverlays(svg);

        // Ideal path (centerline)
        this.renderPath(svg);

        // Wheel tracks derived from Ackermann geometry
        this.renderWheelTracks(svg);

        // Cartoon car
        this.carGroup = this.createCartoonCar();
        svg.appendChild(this.carGroup);

        // Start label
        const startPose = this.lesson.phases[0]?.carPose ?? { x: 0, z: 0, yaw: 0 };
        const label = createSvgElement('text', {
            x: startPose.x.toFixed(3),
            y: (-startPose.z - 2.5).toFixed(3),
            fill: '#ffffff',
            'font-size': '0.6',
            'text-anchor': 'middle',
            'font-family': 'sans-serif',
        });
        label.textContent = 'Start';
        svg.appendChild(label);

        this.container.appendChild(svg);
        return { svg, carGroup: this.carGroup };
    }

    renderRoadMarkings(svg) {
        const line = createSvgElement('line', {
            x1: '-7', y1: '0', x2: '7', y2: '0',
            stroke: '#ffffff', 'stroke-width': '0.15', 'stroke-dasharray': '1 0.8', opacity: '0.5',
        });
        svg.appendChild(line);
    }

    renderPath(svg) {
        const poses = computeLessonPoses(this.lesson);
        if (poses.length < 2) return;

        const pathPoints = poses.map(pose => `${pose.x.toFixed(3)},${(-pose.z).toFixed(3)}`);

        const path = createSvgElement('polyline', {
            points: pathPoints.join(' '),
            fill: 'none',
            stroke: '#facc15',
            'stroke-width': '0.12',
            'stroke-dasharray': '0.4 0.3',
            opacity: '0.8',
        });
        svg.appendChild(path);
    }

    renderWheelTracks(svg) {
        const phases = this.lesson.phases;
        if (phases.length < 2) return;

        const poses = computeLessonPoses(this.lesson);
        if (poses.length === 0) return;

        const tracks = computeWheelTracks(poses, WHEELBASE, TRACK_WIDTH);

        const frontGroup = createSvgElement('g', { 'data-testid': 'wheel-track-group-front' });
        const rearGroup = createSvgElement('g', { 'data-testid': 'wheel-track-group-rear' });

        for (const [key, points] of Object.entries(tracks)) {
            const isFront = key.startsWith('f');
            const pointsAttr = points
                .map(p => `${p.x.toFixed(3)},${(-p.z).toFixed(3)}`)
                .join(' ');

            const polyline = createSvgElement('polyline', {
                points: pointsAttr,
                fill: 'none',
                stroke: isFront ? '#f97316' : '#22d3ee',
                'stroke-width': '0.08',
                opacity: '0.75',
                'data-testid': 'wheel-track',
            });

            if (isFront) {
                frontGroup.appendChild(polyline);
            } else {
                rearGroup.appendChild(polyline);
            }
        }

        svg.appendChild(frontGroup);
        svg.appendChild(rearGroup);
    }

    renderScenarioOverlays(svg) {
        const scenario = this.lesson.scenario;
        if (!scenario) {
            this.renderReferenceCars(svg);
            return;
        }

        const layer = createSvgElement('g', { 'data-testid': 'scenario-overlay-layer' });

        this.renderScenarioGoalZone(layer, scenario.goalZone);
        for (const boundary of scenario.boundaries ?? []) {
            this.renderScenarioLine(layer, boundary, 'scenario-boundary', '#ef4444', '0.12', '0.9');
        }
        for (const marker of scenario.markers ?? []) {
            this.renderScenarioMarker(layer, marker);
        }
        for (const obstacle of scenario.obstacles ?? []) {
            this.renderScenarioObstacle(layer, obstacle);
        }

        svg.appendChild(layer);
    }

    renderScenarioGoalZone(layer, goalZone) {
        if (!goalZone?.id || goalZone.type !== 'oriented-box') return;

        const pose = normalizePose(goalZone.center);
        const width = goalZone.size?.width;
        const length = goalZone.size?.length;
        if (!pose || !isFiniteNumber(width) || !isFiniteNumber(length)) return;

        const zone = createSvgElement('rect', {
            x: svgNumber(-width / 2),
            y: svgNumber(-length / 2),
            width: svgNumber(width),
            height: svgNumber(length),
            fill: '#22c55e',
            opacity: '0.16',
            rx: '0.25',
            stroke: '#86efac',
            'stroke-width': '0.08',
            'data-testid': 'scenario-goal-zone',
            'data-scenario-id': goalZone.id,
            'data-scenario-overlay': 'true',
        });
        zone.setAttribute('transform', poseToSvgTransform(pose));
        layer.appendChild(zone);
    }

    renderScenarioLine(layer, line, testId, stroke, strokeWidth, opacity) {
        if (!line?.id || !hasFinitePoint(line.from) || !hasFinitePoint(line.to)) return;

        layer.appendChild(createSvgElement('line', {
            x1: svgNumber(line.from.x),
            y1: svgNumber(-line.from.z),
            x2: svgNumber(line.to.x),
            y2: svgNumber(-line.to.z),
            stroke,
            'stroke-width': strokeWidth,
            opacity,
            'stroke-linecap': 'round',
            'data-testid': testId,
            'data-scenario-id': line.id,
            'data-scenario-overlay': 'true',
        }));
    }

    renderScenarioMarker(layer, marker) {
        if (!marker?.id) return;

        if (hasFinitePoint(marker.from) && hasFinitePoint(marker.to)) {
            this.renderScenarioLine(layer, marker, 'scenario-marker', '#60a5fa', '0.08', '0.85');
            return;
        }

        if (!hasFinitePoint(marker.point)) return;

        layer.appendChild(createSvgElement('circle', {
            cx: svgNumber(marker.point.x),
            cy: svgNumber(-marker.point.z),
            r: '0.18',
            fill: '#60a5fa',
            stroke: '#dbeafe',
            'stroke-width': '0.05',
            opacity: '0.9',
            'data-testid': 'scenario-marker',
            'data-scenario-id': marker.id,
            'data-scenario-overlay': 'true',
        }));
    }

    renderScenarioObstacle(layer, obstacle) {
        if (!obstacle?.id) return;

        const pose = normalizePose(obstacle.pose);
        if (!pose) return;

        const group = createSvgElement('g', {
            transform: poseToSvgTransform(pose),
            opacity: '0.72',
            'data-testid': 'scenario-obstacle',
            'data-scenario-id': obstacle.id,
            'data-scenario-overlay': 'true',
        });

        let rendered = false;
        if (obstacle.type === 'vehicle') {
            rendered = this.appendScenarioVehicle(group, obstacle);
        } else if (obstacle.type === 'cone') {
            rendered = this.appendScenarioCone(group, obstacle);
        }

        if (rendered) {
            layer.appendChild(group);
        }
    }

    appendScenarioVehicle(group, obstacle) {
        const width = obstacle.size?.width;
        const length = obstacle.size?.length;
        if (!isFiniteNumber(width) || !isFiniteNumber(length)) return false;

        const color = obstacle.role === 'reference-vehicle' ? '#ef4444' : '#64748b';
        group.appendChild(createSvgElement('rect', {
            x: svgNumber(-width / 2),
            y: svgNumber(-length / 2),
            width: svgNumber(width),
            height: svgNumber(length),
            rx: '0.28',
            fill: color,
            stroke: '#e5e7eb',
            'stroke-width': '0.06',
        }));
        group.appendChild(createSvgElement('rect', {
            x: svgNumber(-width * 0.35),
            y: svgNumber(-length * 0.25),
            width: svgNumber(width * 0.7),
            height: svgNumber(length * 0.35),
            rx: '0.12',
            fill: '#1e293b',
            opacity: '0.85',
        }));

        return true;
    }

    appendScenarioCone(group, obstacle) {
        const radius = obstacle.size?.width && isFiniteNumber(obstacle.size.width)
            ? obstacle.size.width / 2
            : 0.18;
        const points = [
            `0,${svgNumber(-radius)}`,
            `${svgNumber(radius)},${svgNumber(radius)}`,
            `${svgNumber(-radius)},${svgNumber(radius)}`,
        ];

        group.appendChild(createSvgElement('polygon', {
            points: points.join(' '),
            fill: '#f97316',
            stroke: '#fed7aa',
            'stroke-width': '0.04',
        }));

        return true;
    }

    renderReferenceCars(svg) {
        const phases = this.lesson.phases;
        if (phases.length === 0) return;

        // Reference car at the starting position (the car the student aligns with).
        const startPose = phases[0].carPose;
        svg.appendChild(this.createParkedCar(startPose, '#ef4444'));

        // Reference target car/zone at the final position.
        const finalPose = phases[phases.length - 1].carPose;
        svg.appendChild(this.createParkedCar(finalPose, '#22c55e'));

        // Target zone highlight behind the final reference car.
        const zone = createSvgElement('rect', {
            x: '-1.1', y: '-2.4', width: '2.2', height: '4.8', fill: '#22c55e', opacity: '0.15', rx: '0.3',
        });
        zone.setAttribute('transform', poseToSvgTransform(finalPose));
        svg.appendChild(zone);
    }

    createParkedCar(pose, color) {
        const group = createSvgElement('g', {
            transform: poseToSvgTransform(pose),
            opacity: '0.6',
        });

        const body = createSvgElement('rect', {
            x: '-0.9', y: '-2.0', width: '1.8', height: '4.0', rx: '0.35', fill: color, stroke: '#ffffff', 'stroke-width': '0.05',
        });
        group.appendChild(body);

        const cabin = createSvgElement('rect', {
            x: '-0.7', y: '-1.0', width: '1.4', height: '1.6', rx: '0.2', fill: '#334155',
        });
        group.appendChild(cabin);

        return group;
    }

    createCartoonCar() {
        const group = createSvgElement('g', {
            'data-testid': 'cartoon-car',
        });

        // Car body (top-down): points upward by default (negative Y).
        const body = createSvgElement('rect', {
            x: '-0.9', y: '-2.0', width: '1.8', height: '4.0', rx: '0.4', fill: '#3b82f6', stroke: '#1e3a8a', 'stroke-width': '0.08',
        });
        group.appendChild(body);

        // Windshield
        const windshield = createSvgElement('rect', {
            x: '-0.65', y: '-1.1', width: '1.3', height: '0.9', rx: '0.15', fill: '#e0f2fe',
        });
        group.appendChild(windshield);

        // Headlights
        const leftLight = createSvgElement('circle', { cx: '-0.5', cy: '-1.75', r: '0.18', fill: '#facc15' });
        const rightLight = createSvgElement('circle', { cx: '0.5', cy: '-1.75', r: '0.18', fill: '#facc15' });
        group.appendChild(leftLight);
        group.appendChild(rightLight);

        // Wheels, aligned with the shared wheelbase/track constants.
        const halfL = WHEELBASE / 2;
        const halfW = TRACK_WIDTH / 2;
        const wheelDefs = [
            { key: 'fl', cx: -halfW, cy: -halfL },
            { key: 'fr', cx: halfW, cy: -halfL },
            { key: 'rl', cx: -halfW, cy: halfL },
            { key: 'rr', cx: halfW, cy: halfL },
        ];

        group.frontWheels = [];
        group.rearWheels = [];

        for (const def of wheelDefs) {
            const isFront = def.key.startsWith('f');
            const wheel = createSvgElement('g', {
                'data-wheel': def.key,
                'data-axle': isFront ? 'front' : 'rear',
            });

            const rect = createSvgElement('rect', {
                x: '-0.12', y: '-0.18', width: '0.24', height: '0.36',
                rx: '0.04', fill: '#111827',
                stroke: isFront ? '#f97316' : '#22d3ee',
                'stroke-width': '0.04',
            });
            wheel.appendChild(rect);
            wheel.setAttribute('transform', `translate(${def.cx.toFixed(3)}, ${def.cy.toFixed(3)})`);

            group.appendChild(wheel);
            if (isFront) {
                group.frontWheels.push(wheel);
            } else {
                group.rearWheels.push(wheel);
            }
        }

        return group;
    }
}

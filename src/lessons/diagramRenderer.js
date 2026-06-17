import { poseToSvgTransform } from './svgUtils.js';
import { computeKinematicPath } from './kinematicPath.js';
import {
    WHEELBASE,
    TRACK_WIDTH,
    computeWheelPositions,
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

        // Ideal path (centerline)
        this.renderPath(svg);

        // Wheel tracks derived from Ackermann geometry
        this.renderWheelTracks(svg);

        // Target zone and reference cars
        this.renderReferenceCars(svg);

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
        const phases = this.lesson.phases;
        if (phases.length < 2) return;

        const pathPoints = [];
        for (let i = 0; i < phases.length - 1; i++) {
            const segment = computeKinematicPath(phases[i].carPose, phases[i + 1].carPose, 20);
            for (const pose of segment) {
                pathPoints.push(`${pose.x.toFixed(3)},${(-pose.z).toFixed(3)}`);
            }
        }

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

        const poses = [];
        for (let i = 0; i < phases.length - 1; i++) {
            const segment = computeKinematicPath(phases[i].carPose, phases[i + 1].carPose, 20);
            // Avoid duplicating the shared phase pose between segments.
            if (i === 0) {
                poses.push(...segment);
            } else {
                poses.push(...segment.slice(1));
            }
        }

        if (poses.length === 0) return;

        const tracks = computeWheelTracks(poses, WHEELBASE, TRACK_WIDTH);

        const frontGroup = createSvgElement('g', { 'data-testid': 'wheel-track-group' });
        const rearGroup = createSvgElement('g', { 'data-testid': 'wheel-track-group' });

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

        // Small wheel markers at each phase pose.
        this.renderWheelMarkers(svg, phases.map(p => p.carPose));
    }

    renderWheelMarkers(svg, poses) {
        const group = createSvgElement('g', { 'data-testid': 'wheel-marker-group' });
        const halfL = WHEELBASE / 2;
        const halfW = TRACK_WIDTH / 2;

        const localOffsets = [
            { x: -halfW, z: halfL },
            { x: halfW, z: halfL },
            { x: -halfW, z: -halfL },
            { x: halfW, z: -halfL },
        ];

        for (const pose of poses) {
            for (const offset of localOffsets) {
                const cos = Math.cos(pose.yaw);
                const sin = Math.sin(pose.yaw);
                const wx = pose.x + (offset.x * cos - offset.z * sin);
                const wz = pose.z + (offset.x * sin + offset.z * cos);

                const marker = createSvgElement('circle', {
                    cx: wx.toFixed(3),
                    cy: (-wz).toFixed(3),
                    r: '0.12',
                    fill: '#ffffff',
                    opacity: '0.5',
                    'data-testid': 'wheel-marker',
                });
                group.appendChild(marker);
            }
        }

        svg.appendChild(group);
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
        const wheelPositions = [
            { cx: -halfW, cy: -halfL },
            { cx: halfW, cy: -halfL },
            { cx: -halfW, cy: halfL },
            { cx: halfW, cy: halfL },
        ];
        for (const pos of wheelPositions) {
            const wheel = createSvgElement('circle', {
                cx: pos.cx.toFixed(3), cy: pos.cy.toFixed(3), r: '0.22', fill: '#111827',
            });
            group.appendChild(wheel);
        }

        return group;
    }
}

export const REQUIRED_MANEUVERS = [
    'parallel',
    'perpendicular',
    'angle',
    'reverseBay',
    'curbJudgment',
];

const REQUIRED_TOP_LEVEL_FIELDS = [
    'id',
    'title',
    'summary',
    'maneuverType',
    'studySteps',
    'referencePoints',
    'phases',
    'scenario',
    'scoringRubric',
    'feedbackRules',
    'observationPrompts',
];

function createResult(errors) {
    return {
        valid: errors.length === 0,
        errors,
    };
}

function addError(errors, path, code, message) {
    errors.push({ path, code, message });
}

function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isNonEmptyString(value) {
    return typeof value === 'string' && value.trim().length > 0;
}

function requireString(value, path, errors) {
    if (!isNonEmptyString(value)) {
        addError(errors, path, 'required', `${path} is required`);
    }
}

function requireArray(value, path, errors) {
    if (!Array.isArray(value) || value.length === 0) {
        addError(errors, path, 'required', `${path} must be a non-empty array`);
        return false;
    }
    return true;
}

function requireObject(value, path, errors) {
    if (!isObject(value)) {
        addError(errors, path, 'required', `${path} must be an object`);
        return false;
    }
    return true;
}

function requireFiniteNumber(value, path, errors) {
    if (typeof value !== 'number' || !Number.isFinite(value)) {
        addError(errors, path, 'finite-number', `${path} must be a finite number`);
    }
}

function validatePoint(value, path, errors) {
    if (!requireObject(value, path, errors)) return;
    requireFiniteNumber(value.x, `${path}.x`, errors);
    requireFiniteNumber(value.z, `${path}.z`, errors);
}

function validatePose(value, path, errors, includeY = false) {
    if (!requireObject(value, path, errors)) return;
    requireFiniteNumber(value.x, `${path}.x`, errors);
    if (includeY) {
        requireFiniteNumber(value.y, `${path}.y`, errors);
    }
    requireFiniteNumber(value.z, `${path}.z`, errors);
    requireFiniteNumber(value.yaw, `${path}.yaw`, errors);
}

function validateSize(value, path, errors) {
    if (!requireObject(value, path, errors)) return;
    requireFiniteNumber(value.width, `${path}.width`, errors);
    requireFiniteNumber(value.length, `${path}.length`, errors);
}

function validateFiniteNumberFields(value, path, errors) {
    if (!requireObject(value, path, errors)) return;
    for (const [key, fieldValue] of Object.entries(value)) {
        requireFiniteNumber(fieldValue, `${path}.${key}`, errors);
    }
}

function validateStringItems(items, path, errors) {
    if (!requireArray(items, path, errors)) return;
    for (let index = 0; index < items.length; index += 1) {
        if (!isNonEmptyString(items[index])) {
            addError(errors, `${path}[${index}]`, 'required', `${path}[${index}] must be a non-empty string`);
        }
    }
}

function validateUniqueItemIds(items, path, errors) {
    const ids = new Set();
    for (let index = 0; index < items.length; index += 1) {
        const idPath = `${path}[${index}].id`;
        const id = items[index]?.id;
        requireString(id, idPath, errors);
        if (isNonEmptyString(id)) {
            if (ids.has(id)) {
                addError(errors, idPath, 'duplicate', `${idPath} must be unique`);
            }
            ids.add(id);
        }
    }
}

function validateStudySteps(steps, path, errors) {
    if (!requireArray(steps, path, errors)) return;
    validateUniqueItemIds(steps, path, errors);
    for (let index = 0; index < steps.length; index += 1) {
        const step = steps[index];
        const stepPath = `${path}[${index}]`;
        if (!requireObject(step, stepPath, errors)) continue;
        requireString(step.title, `${stepPath}.title`, errors);
        requireString(step.detail, `${stepPath}.detail`, errors);
    }
}

function validateReferencePoints(referencePoints, path, errors) {
    if (!requireArray(referencePoints, path, errors)) return;
    validateUniqueItemIds(referencePoints, path, errors);
    for (let index = 0; index < referencePoints.length; index += 1) {
        const point = referencePoints[index];
        const pointPath = `${path}[${index}]`;
        if (!requireObject(point, pointPath, errors)) continue;
        requireString(point.label, `${pointPath}.label`, errors);
        requireString(point.description, `${pointPath}.description`, errors);
        if (point.pose !== undefined) {
            validatePose(point.pose, `${pointPath}.pose`, errors);
        }
        if (point.point !== undefined) {
            validatePoint(point.point, `${pointPath}.point`, errors);
        }
    }
}

function validateObservationPrompts(prompts, path, errors) {
    if (!requireArray(prompts, path, errors)) return;
    validateUniqueItemIds(prompts, path, errors);
    for (let index = 0; index < prompts.length; index += 1) {
        const prompt = prompts[index];
        const promptPath = `${path}[${index}]`;
        if (!requireObject(prompt, promptPath, errors)) continue;
        requireString(prompt.timing, `${promptPath}.timing`, errors);
        requireString(prompt.prompt, `${promptPath}.prompt`, errors);
    }
}

function validatePhases(phases, path, errors) {
    if (!requireArray(phases, path, errors)) return;
    validateUniqueItemIds(phases, path, errors);
    for (let index = 0; index < phases.length; index += 1) {
        const phase = phases[index];
        const phasePath = `${path}[${index}]`;
        if (!requireObject(phase, phasePath, errors)) continue;
        requireString(phase.caption, `${phasePath}.caption`, errors);
        validatePose(phase.carPose, `${phasePath}.carPose`, errors);
    }
}

function validateGoalZone(goalZone, path, errors) {
    if (!requireObject(goalZone, path, errors)) return;
    requireString(goalZone.id, `${path}.id`, errors);
    validatePose(goalZone.center, `${path}.center`, errors);
    validateSize(goalZone.size, `${path}.size`, errors);
    requireFiniteNumber(goalZone.headingTolerance, `${path}.headingTolerance`, errors);
    if (goalZone.positionTolerance !== undefined) {
        if (requireObject(goalZone.positionTolerance, `${path}.positionTolerance`, errors)) {
            requireFiniteNumber(goalZone.positionTolerance.x, `${path}.positionTolerance.x`, errors);
            requireFiniteNumber(goalZone.positionTolerance.z, `${path}.positionTolerance.z`, errors);
        }
    }
}

function validateBoundary(boundary, path, errors) {
    if (!requireObject(boundary, path, errors)) return;
    requireString(boundary.id, `${path}.id`, errors);
    requireString(boundary.type, `${path}.type`, errors);
    if (boundary.from !== undefined) validatePoint(boundary.from, `${path}.from`, errors);
    if (boundary.to !== undefined) validatePoint(boundary.to, `${path}.to`, errors);
    if (boundary.center !== undefined) validatePoint(boundary.center, `${path}.center`, errors);
    if (boundary.size !== undefined) validateSize(boundary.size, `${path}.size`, errors);
}

function validateObstacle(obstacle, path, errors) {
    if (!requireObject(obstacle, path, errors)) return;
    requireString(obstacle.id, `${path}.id`, errors);
    requireString(obstacle.type, `${path}.type`, errors);
    validatePose(obstacle.pose, `${path}.pose`, errors);
    validateSize(obstacle.size, `${path}.size`, errors);
}

function validateMarker(marker, path, errors) {
    if (!requireObject(marker, path, errors)) return;
    requireString(marker.id, `${path}.id`, errors);
    requireString(marker.type, `${path}.type`, errors);
    if (marker.from !== undefined) validatePoint(marker.from, `${path}.from`, errors);
    if (marker.to !== undefined) validatePoint(marker.to, `${path}.to`, errors);
    if (marker.point !== undefined) validatePoint(marker.point, `${path}.point`, errors);
    if (marker.pose !== undefined) validatePose(marker.pose, `${path}.pose`, errors);
}

function validateScenario(scenario, path, errors) {
    if (!requireObject(scenario, path, errors)) return;

    validatePose(scenario.startPose, `${path}.startPose`, errors, true);
    validateGoalZone(scenario.goalZone, `${path}.goalZone`, errors);

    if (requireArray(scenario.boundaries, `${path}.boundaries`, errors)) {
        validateUniqueItemIds(scenario.boundaries, `${path}.boundaries`, errors);
        for (let index = 0; index < scenario.boundaries.length; index += 1) {
            validateBoundary(scenario.boundaries[index], `${path}.boundaries[${index}]`, errors);
        }
    }

    if (requireArray(scenario.obstacles, `${path}.obstacles`, errors)) {
        validateUniqueItemIds(scenario.obstacles, `${path}.obstacles`, errors);
        for (let index = 0; index < scenario.obstacles.length; index += 1) {
            validateObstacle(scenario.obstacles[index], `${path}.obstacles[${index}]`, errors);
        }
    }

    if (requireArray(scenario.markers, `${path}.markers`, errors)) {
        validateUniqueItemIds(scenario.markers, `${path}.markers`, errors);
        for (let index = 0; index < scenario.markers.length; index += 1) {
            validateMarker(scenario.markers[index], `${path}.markers[${index}]`, errors);
        }
    }

    validateStringItems(scenario.allowedDirections, `${path}.allowedDirections`, errors);

    if (requireObject(scenario.reset, `${path}.reset`, errors)) {
        requireString(scenario.reset.behavior, `${path}.reset.behavior`, errors);
        validatePose(scenario.reset.pose, `${path}.reset.pose`, errors, true);
    }
}

function validateScoringRubric(rubric, path, errors) {
    if (!requireObject(rubric, path, errors)) return;

    const requiredSections = [
        'finalPosition',
        'heading',
        'alignment',
        'speedControl',
        'corrections',
        'violations',
        'classification',
    ];
    for (const section of requiredSections) {
        requireObject(rubric[section], `${path}.${section}`, errors);
    }

    if (isObject(rubric.finalPosition)) {
        requireFiniteNumber(rubric.finalPosition.maxOffset, `${path}.finalPosition.maxOffset`, errors);
        requireFiniteNumber(rubric.finalPosition.seriousOffset, `${path}.finalPosition.seriousOffset`, errors);
    }
    if (isObject(rubric.heading)) {
        requireFiniteNumber(rubric.heading.maxError, `${path}.heading.maxError`, errors);
        requireFiniteNumber(rubric.heading.seriousError, `${path}.heading.seriousError`, errors);
    }
    if (isObject(rubric.alignment)) {
        for (const [ruleName, rule] of Object.entries(rubric.alignment)) {
            validateFiniteNumberFields(rule, `${path}.alignment.${ruleName}`, errors);
        }
    }
    if (isObject(rubric.speedControl)) {
        requireFiniteNumber(rubric.speedControl.maxSpeed, `${path}.speedControl.maxSpeed`, errors);
        requireFiniteNumber(rubric.speedControl.harshInputLimit, `${path}.speedControl.harshInputLimit`, errors);
    }
    if (isObject(rubric.corrections)) {
        requireFiniteNumber(rubric.corrections.minorFaultAfter, `${path}.corrections.minorFaultAfter`, errors);
        requireFiniteNumber(rubric.corrections.seriousFaultAfter, `${path}.corrections.seriousFaultAfter`, errors);
    }
    if (isObject(rubric.classification)) {
        requireFiniteNumber(rubric.classification.passMaxMinorFaults, `${path}.classification.passMaxMinorFaults`, errors);
        requireFiniteNumber(rubric.classification.minorFaultMaxScore, `${path}.classification.minorFaultMaxScore`, errors);
        requireFiniteNumber(rubric.classification.seriousFailureScore, `${path}.classification.seriousFailureScore`, errors);
    }
}

function validateFeedbackRules(rules, path, errors) {
    if (!requireArray(rules, path, errors)) return;
    validateUniqueItemIds(rules, path, errors);
    for (let index = 0; index < rules.length; index += 1) {
        const rule = rules[index];
        const rulePath = `${path}[${index}]`;
        if (!requireObject(rule, rulePath, errors)) continue;
        requireString(rule.trigger, `${rulePath}.trigger`, errors);
        requireString(rule.message, `${rulePath}.message`, errors);
    }
}

export function validateLesson(lesson, key = 'lesson') {
    const errors = [];
    const lessonPath = isNonEmptyString(lesson?.id) ? lesson.id : key;

    if (!requireObject(lesson, lessonPath, errors)) {
        return createResult(errors);
    }

    for (const field of REQUIRED_TOP_LEVEL_FIELDS) {
        if (lesson[field] === undefined || lesson[field] === null) {
            addError(errors, `${lessonPath}.${field}`, 'required', `${lessonPath}.${field} is required`);
        }
    }

    requireString(lesson.id, `${lessonPath}.id`, errors);
    requireString(lesson.title, `${lessonPath}.title`, errors);
    requireString(lesson.summary, `${lessonPath}.summary`, errors);
    requireString(lesson.maneuverType, `${lessonPath}.maneuverType`, errors);

    if (isNonEmptyString(lesson.maneuverType) && !REQUIRED_MANEUVERS.includes(lesson.maneuverType)) {
        addError(
            errors,
            `${lessonPath}.maneuverType`,
            'unknown-maneuver',
            `${lessonPath}.maneuverType is not a required maneuver`
        );
    }

    validateStudySteps(lesson.studySteps, `${lessonPath}.studySteps`, errors);
    validateReferencePoints(lesson.referencePoints, `${lessonPath}.referencePoints`, errors);
    validateObservationPrompts(lesson.observationPrompts, `${lessonPath}.observationPrompts`, errors);
    validatePhases(lesson.phases, `${lessonPath}.phases`, errors);
    validateScenario(lesson.scenario, `${lessonPath}.scenario`, errors);
    validateScoringRubric(lesson.scoringRubric, `${lessonPath}.scoringRubric`, errors);
    validateFeedbackRules(lesson.feedbackRules, `${lessonPath}.feedbackRules`, errors);

    return createResult(errors);
}

export function validateLessons(lessons) {
    const errors = [];
    const lessonResults = {};

    if (!isObject(lessons) || Object.keys(lessons).length === 0) {
        addError(errors, 'lessons', 'required', 'lessons must be a non-empty object');
        return {
            valid: false,
            errors,
            lessonResults,
        };
    }

    const lessonIds = new Set();
    const maneuverTypes = new Set();

    for (const [key, lesson] of Object.entries(lessons)) {
        const result = validateLesson(lesson, key);
        lessonResults[key] = result;
        errors.push(...result.errors);

        if (isNonEmptyString(lesson?.id)) {
            if (lessonIds.has(lesson.id)) {
                addError(errors, `${key}.id`, 'duplicate', `${key}.id must be unique`);
            }
            lessonIds.add(lesson.id);
        }

        if (isNonEmptyString(lesson?.maneuverType)) {
            if (maneuverTypes.has(lesson.maneuverType)) {
                addError(errors, `${key}.maneuverType`, 'duplicate', `${key}.maneuverType must be unique`);
            }
            maneuverTypes.add(lesson.maneuverType);
        }
    }

    for (const required of REQUIRED_MANEUVERS) {
        if (!maneuverTypes.has(required)) {
            addError(errors, `maneuvers.${required}`, 'required', `${required} maneuver is required`);
        }
    }

    return {
        valid: errors.length === 0,
        errors,
        lessonResults,
    };
}

const MAX_SCORE = 100;
const MINOR_FAULT_PENALTY = 5;

function isObject(value) {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isFiniteNumber(value) {
    return typeof value === 'number' && Number.isFinite(value);
}

function normalizeSeverity(value, fallback = 'minor') {
    return value === 'serious' || value === 'minor' ? value : fallback;
}

function addViolation(violations, code, severity, message, path, details = {}) {
    violations.push({
        code,
        severity,
        message,
        path,
        ...details,
    });
}

function addInvalid(violations, path, message) {
    addViolation(violations, 'invalid-attempt', 'serious', message, path);
}

function addInvalidLesson(violations, path, message) {
    addViolation(violations, 'invalid-lesson', 'serious', message, path);
}

function validateFiniteNumber(value, path, violations, invalidReporter = addInvalid) {
    if (isFiniteNumber(value)) return true;
    invalidReporter(violations, path, `${path} must be a finite number`);
    return false;
}

function hasFinitePose(pose, path, violations, invalidReporter = addInvalid) {
    if (!isObject(pose)) {
        invalidReporter(violations, path, `${path} must be an object`);
        return false;
    }

    const xValid = validateFiniteNumber(pose.x, `${path}.x`, violations, invalidReporter);
    const zValid = validateFiniteNumber(pose.z, `${path}.z`, violations, invalidReporter);
    const yawValid = validateFiniteNumber(pose.yaw, `${path}.yaw`, violations, invalidReporter);
    return xValid && zValid && yawValid;
}

function hasFiniteGoalZone(goalZone, violations) {
    if (!isObject(goalZone)) {
        addInvalidLesson(violations, 'lesson.scenario.goalZone', 'lesson.scenario.goalZone must be an object');
        return false;
    }

    let valid = true;
    if (!hasFinitePose(goalZone.center, 'lesson.scenario.goalZone.center', violations, addInvalidLesson)) {
        valid = false;
    }

    if (!isObject(goalZone.size)) {
        addInvalidLesson(
            violations,
            'lesson.scenario.goalZone.size',
            'lesson.scenario.goalZone.size must be an object'
        );
        valid = false;
    } else {
        valid = validateFiniteNumber(
            goalZone.size.width,
            'lesson.scenario.goalZone.size.width',
            violations,
            addInvalidLesson
        ) && valid;
        valid = validateFiniteNumber(
            goalZone.size.length,
            'lesson.scenario.goalZone.size.length',
            violations,
            addInvalidLesson
        ) && valid;
    }

    return valid;
}

function optionalNumber(value, path, violations) {
    if (value === undefined || value === null) return true;
    return validateFiniteNumber(value, path, violations);
}

function optionalArray(value, path, violations) {
    if (value === undefined || value === null) return true;
    if (Array.isArray(value)) return true;
    addInvalid(violations, path, `${path} must be an array when provided`);
    return false;
}

function optionalObservationChecks(value, path, violations) {
    if (value === undefined || value === null) return true;
    if (Array.isArray(value) || isObject(value)) return true;
    addInvalid(violations, path, `${path} must be an object or array when provided`);
    return false;
}

function createEmptyBreakdown() {
    return {
        finalPosition: { checked: false },
        heading: { checked: false },
        alignment: { checked: false, checks: [] },
        speedControl: { checked: false },
        corrections: { checked: false },
        observations: { checked: false, missed: [] },
        contacts: { checked: false, count: 0 },
        boundaries: { checked: false, count: 0 },
    };
}

function invalidResult(violations, breakdown = createEmptyBreakdown()) {
    return {
        passed: false,
        classification: 'invalid',
        score: {
            total: 0,
            max: MAX_SCORE,
            minorFaults: violations.filter(violation => violation.severity === 'minor').length,
            seriousFaults: violations.filter(violation => violation.severity === 'serious').length,
            breakdown,
        },
        violations,
        feedback: [],
    };
}

export function normalizeAngle(angle) {
    if (!isFiniteNumber(angle)) return NaN;

    const fullTurn = Math.PI * 2;
    let normalized = (angle + Math.PI) % fullTurn;
    if (normalized < 0) {
        normalized += fullTurn;
    }
    return normalized - Math.PI;
}

export function headingDifference(actualYaw, targetYaw) {
    return Math.abs(normalizeAngle(actualYaw - targetYaw));
}

export function localPoseInGoalZone(finalPose, goalZone) {
    const dx = finalPose.x - goalZone.center.x;
    const dz = finalPose.z - goalZone.center.z;
    const yaw = goalZone.center.yaw;
    const cos = Math.cos(yaw);
    const sin = Math.sin(yaw);

    return {
        x: dx * cos + dz * sin,
        z: -dx * sin + dz * cos,
    };
}

export function checkGoalZone(finalPose, goalZone) {
    const local = localPoseInGoalZone(finalPose, goalZone);
    const halfWidth = goalZone.size.width / 2;
    const halfLength = goalZone.size.length / 2;
    const tolerance = goalZone.positionTolerance ?? {};
    const lateralLimit = halfWidth + (isFiniteNumber(tolerance.x) ? tolerance.x : 0);
    const longitudinalLimit = halfLength + (isFiniteNumber(tolerance.z) ? tolerance.z : 0);
    const lateralExcess = Math.max(0, Math.abs(local.x) - lateralLimit);
    const longitudinalExcess = Math.max(0, Math.abs(local.z) - longitudinalLimit);
    const error = Math.max(lateralExcess, longitudinalExcess);

    return {
        inside: error === 0,
        local,
        lateralLimit,
        longitudinalLimit,
        lateralExcess,
        longitudinalExcess,
        error,
    };
}

function checkFinalPosition(lesson, attempt, violations, breakdown) {
    const goalZone = lesson.scenario.goalZone;
    const rubric = lesson.scoringRubric?.finalPosition;
    const goalCheck = checkGoalZone(attempt.finalPose, goalZone);

    breakdown.finalPosition = {
        checked: true,
        inside: goalCheck.inside,
        error: goalCheck.error,
        local: goalCheck.local,
        lateralLimit: goalCheck.lateralLimit,
        longitudinalLimit: goalCheck.longitudinalLimit,
    };

    if (goalCheck.inside) return;

    const maxOffset = isFiniteNumber(rubric?.maxOffset) ? rubric.maxOffset : 0;
    const seriousOffset = isFiniteNumber(rubric?.seriousOffset) ? rubric.seriousOffset : maxOffset;
    const severity = goalCheck.error > seriousOffset ? 'serious' : 'minor';
    const threshold = severity === 'serious' ? seriousOffset : maxOffset;

    addViolation(
        violations,
        'final-position-outside',
        severity,
        'Final vehicle position is outside the lesson goal zone.',
        'attempt.finalPose',
        { value: goalCheck.error, threshold }
    );
}

function checkHeading(lesson, attempt, violations, breakdown) {
    const goalZone = lesson.scenario.goalZone;
    const rubric = lesson.scoringRubric?.heading;
    const error = headingDifference(attempt.finalPose.yaw, goalZone.center.yaw);
    const goalTolerance = isFiniteNumber(goalZone.headingTolerance) ? goalZone.headingTolerance : Infinity;
    const rubricTolerance = isFiniteNumber(rubric?.maxError) ? rubric.maxError : Infinity;
    const maxError = Math.min(goalTolerance, rubricTolerance);
    const seriousError = isFiniteNumber(rubric?.seriousError) ? rubric.seriousError : maxError;

    breakdown.heading = {
        checked: true,
        error,
        maxError,
        seriousError,
    };

    if (error <= maxError) return;

    addViolation(
        violations,
        'heading-error',
        error > seriousError ? 'serious' : 'minor',
        'Final vehicle heading does not match the goal zone.',
        'attempt.finalPose.yaw',
        { value: error, threshold: error > seriousError ? seriousError : maxError }
    );
}

function scenarioItemsById(lesson) {
    const items = new Map();
    for (const collectionName of ['boundaries', 'obstacles', 'markers']) {
        const collection = lesson.scenario?.[collectionName];
        if (!Array.isArray(collection)) continue;
        for (const item of collection) {
            if (item?.id) {
                items.set(item.id, item);
            }
        }
    }
    return items;
}

function contactCode(contact, items) {
    const identifiers = [
        contact?.type,
        contact?.role,
        contact?.targetType,
        contact?.targetRole,
        contact?.targetId,
        contact?.boundaryId,
        contact?.obstacleId,
        contact?.markerId,
        contact?.id,
    ].filter(Boolean).map(value => String(value).toLowerCase());

    for (const id of [contact?.targetId, contact?.boundaryId, contact?.obstacleId, contact?.markerId, contact?.id]) {
        const item = items.get(id);
        if (item) {
            identifiers.push(String(item.id ?? '').toLowerCase());
            identifiers.push(String(item.type ?? '').toLowerCase());
            identifiers.push(String(item.role ?? '').toLowerCase());
        }
    }

    if (identifiers.some(value => value.includes('curb'))) return 'curb-contact';
    if (identifiers.some(value => value.includes('boundary') || value.includes('line'))) return 'boundary-contact';
    return 'collision';
}

function checkContacts(lesson, attempt, violations, breakdown) {
    const contacts = Array.isArray(attempt.contacts) ? attempt.contacts : [];
    const items = scenarioItemsById(lesson);
    const rubric = lesson.scoringRubric?.violations ?? {};

    breakdown.contacts = {
        checked: true,
        count: contacts.length,
    };

    contacts.forEach((contact, index) => {
        const code = contactCode(contact, items);
        const severity = code === 'curb-contact'
            ? normalizeSeverity(rubric.curbContact, 'serious')
            : normalizeSeverity(rubric.collision, 'serious');

        addViolation(
            violations,
            code,
            severity,
            code === 'curb-contact'
                ? 'Vehicle contacted the curb.'
                : 'Vehicle contacted a boundary or obstacle.',
            `attempt.contacts[${index}]`,
            { targetId: contact?.targetId ?? contact?.boundaryId ?? contact?.obstacleId ?? null }
        );
    });
}

function boundaryCrossingCode(crossing, item) {
    const id = String(crossing?.boundaryId ?? crossing?.targetId ?? item?.id ?? '').toLowerCase();
    if (id.includes('front')) return 'front-boundary-crossing';
    if (id.includes('curb')) return 'curb-boundary-crossing';
    return 'boundary-crossing';
}

function checkBoundaryCrossings(lesson, attempt, violations, breakdown) {
    const boundaryCrossings = Array.isArray(attempt.boundaryCrossings) ? attempt.boundaryCrossings : [];
    const items = scenarioItemsById(lesson);
    const severity = normalizeSeverity(lesson.scoringRubric?.violations?.boundaryCrossing, 'serious');

    breakdown.boundaries = {
        checked: true,
        count: boundaryCrossings.length,
    };

    boundaryCrossings.forEach((crossing, index) => {
        const id = crossing?.boundaryId ?? crossing?.targetId ?? crossing?.id;
        const item = items.get(id);
        addViolation(
            violations,
            boundaryCrossingCode(crossing, item),
            severity,
            'Vehicle crossed a lesson boundary.',
            `attempt.boundaryCrossings[${index}]`,
            { boundaryId: id ?? null }
        );
    });
}

function checkSpeedControl(lesson, attempt, violations, breakdown) {
    const rubric = lesson.scoringRubric?.speedControl;
    if (!isObject(rubric)) return;

    const maxSpeedKmh = isFiniteNumber(attempt.maxSpeedKmh) ? attempt.maxSpeedKmh : null;
    const harshInputCount = isFiniteNumber(attempt.harshInputCount) ? attempt.harshInputCount : 0;

    breakdown.speedControl = {
        checked: true,
        maxSpeedKmh,
        harshInputCount,
        maxSpeed: rubric.maxSpeed,
        harshInputLimit: rubric.harshInputLimit,
    };

    if (isFiniteNumber(maxSpeedKmh) && isFiniteNumber(rubric.maxSpeed) && maxSpeedKmh > rubric.maxSpeed) {
        addViolation(
            violations,
            'speed-too-high',
            'minor',
            'Attempt speed exceeded the lesson limit.',
            'attempt.maxSpeedKmh',
            {
                value: maxSpeedKmh,
                threshold: rubric.maxSpeed,
                feedbackTriggers: ['approach-speed-high'],
            }
        );
    }

    if (
        isFiniteNumber(harshInputCount)
        && isFiniteNumber(rubric.harshInputLimit)
        && harshInputCount > rubric.harshInputLimit
    ) {
        addViolation(
            violations,
            'harsh-control-inputs',
            'serious',
            'Attempt used too many harsh steering, throttle, or braking inputs.',
            'attempt.harshInputCount',
            { value: harshInputCount, threshold: rubric.harshInputLimit }
        );
    }
}

function checkCorrections(lesson, attempt, violations, breakdown) {
    const rubric = lesson.scoringRubric?.corrections;
    if (!isObject(rubric)) return;

    const corrections = isFiniteNumber(attempt.corrections) ? attempt.corrections : 0;
    breakdown.corrections = {
        checked: true,
        corrections,
        minorFaultAfter: rubric.minorFaultAfter,
        seriousFaultAfter: rubric.seriousFaultAfter,
    };

    if (isFiniteNumber(rubric.seriousFaultAfter) && corrections > rubric.seriousFaultAfter) {
        addViolation(
            violations,
            'correction-count',
            'serious',
            'Attempt used too many correction moves.',
            'attempt.corrections',
            { value: corrections, threshold: rubric.seriousFaultAfter }
        );
        return;
    }

    if (isFiniteNumber(rubric.minorFaultAfter) && corrections > rubric.minorFaultAfter) {
        addViolation(
            violations,
            'correction-count',
            'minor',
            'Attempt used more correction moves than the lesson target.',
            'attempt.corrections',
            { value: corrections, threshold: rubric.minorFaultAfter }
        );
    }
}

function checkedObservationIds(observationChecks) {
    if (Array.isArray(observationChecks)) {
        return new Set(observationChecks.filter(value => typeof value === 'string'));
    }

    if (!isObject(observationChecks)) {
        return new Set();
    }

    return new Set(Object.entries(observationChecks)
        .filter(([, value]) => value === true || value?.checked === true)
        .map(([key]) => key));
}

function checkObservations(lesson, attempt, violations, breakdown) {
    const prompts = Array.isArray(lesson.observationPrompts) ? lesson.observationPrompts : [];
    if (prompts.length === 0) return;

    const checkedIds = checkedObservationIds(attempt.observationChecks);
    const missed = [];

    for (const prompt of prompts) {
        if (!prompt?.id || checkedIds.has(prompt.id)) continue;
        missed.push(prompt.id);
        addViolation(
            violations,
            'observation-missed',
            'minor',
            'Required observation check was missed.',
            `attempt.observationChecks.${prompt.id}`,
            {
                promptId: prompt.id,
                feedbackTriggers: [`${prompt.id}-missed`],
            }
        );
    }

    breakdown.observations = {
        checked: true,
        required: prompts.map(prompt => prompt.id).filter(Boolean),
        missed,
    };
}

function addAlignmentViolation(violations, code, severity, message, path, value, threshold) {
    addViolation(violations, code, severity, message, path, { value, threshold });
}

function checkCurbDistance(rule, attempt, violations, checks) {
    if (!isFiniteNumber(attempt.curbDistance)) return;

    const value = attempt.curbDistance;
    checks.push({ name: 'curbDistance', value, rule });

    if (isFiniteNumber(rule.seriousMax) && value > rule.seriousMax) {
        addAlignmentViolation(
            violations,
            'curb-distance-high',
            'serious',
            'Final curb distance is much too large.',
            'attempt.curbDistance',
            value,
            rule.seriousMax
        );
        return;
    }
    if (isFiniteNumber(rule.max) && value > rule.max) {
        addAlignmentViolation(
            violations,
            'curb-distance-high',
            'minor',
            'Final curb distance is too large.',
            'attempt.curbDistance',
            value,
            rule.max
        );
        return;
    }
    if (isFiniteNumber(rule.min) && value < rule.min) {
        addAlignmentViolation(
            violations,
            'curb-distance-low',
            value <= 0 ? 'serious' : 'minor',
            'Final curb distance is too small.',
            'attempt.curbDistance',
            value,
            rule.min
        );
    }
}

function checkOffsetRule(rule, attempt, metricNames, code, path, violations, checks) {
    const found = metricNames.find(name => isFiniteNumber(attempt[name]));
    if (!found) return;

    const value = Math.abs(attempt[found]);
    const max = rule.maxLateralOffset ?? rule.maxLongitudinalOffset ?? rule.maxError;
    const serious = rule.seriousLateralOffset ?? rule.seriousLongitudinalOffset ?? rule.seriousError;
    checks.push({ name: found, value, rule });

    if (isFiniteNumber(serious) && value > serious) {
        addAlignmentViolation(violations, code, 'serious', 'Alignment error exceeds the serious threshold.', path, value, serious);
        return;
    }
    if (isFiniteNumber(max) && value > max) {
        addAlignmentViolation(violations, code, 'minor', 'Alignment error exceeds the lesson target.', path, value, max);
    }
}

function checkFrontBoundaryClearance(rule, attempt, violations, checks) {
    if (!isFiniteNumber(attempt.frontBoundaryClearance)) return;

    const value = attempt.frontBoundaryClearance;
    checks.push({ name: 'frontBoundaryClearance', value, rule });

    if (isFiniteNumber(rule.seriousUnder) && value <= rule.seriousUnder) {
        addAlignmentViolation(
            violations,
            'front-boundary-crossing',
            'serious',
            'Vehicle crossed the front boundary clearance limit.',
            'attempt.frontBoundaryClearance',
            value,
            rule.seriousUnder
        );
        return;
    }
    if (isFiniteNumber(rule.min) && value < rule.min) {
        addAlignmentViolation(
            violations,
            'front-boundary-close',
            'minor',
            'Vehicle stopped too close to the front boundary.',
            'attempt.frontBoundaryClearance',
            value,
            rule.min
        );
    }
}

function checkRearBoundaryClearance(rule, attempt, violations, checks) {
    if (!isFiniteNumber(attempt.rearBoundaryClearance)) return;

    const value = attempt.rearBoundaryClearance;
    checks.push({ name: 'rearBoundaryClearance', value, rule });

    if (isFiniteNumber(rule.seriousUnder) && value <= rule.seriousUnder) {
        addAlignmentViolation(
            violations,
            'rear-boundary-crossing',
            'serious',
            'Vehicle crossed the rear boundary clearance limit.',
            'attempt.rearBoundaryClearance',
            value,
            rule.seriousUnder
        );
        return;
    }
    if (isFiniteNumber(rule.min) && value < rule.min) {
        addAlignmentViolation(
            violations,
            'rear-boundary-close',
            'minor',
            'Vehicle stopped too close to the rear boundary.',
            'attempt.rearBoundaryClearance',
            value,
            rule.min
        );
    }
}

function checkAlignment(lesson, attempt, violations, breakdown) {
    const alignment = lesson.scoringRubric?.alignment;
    if (!isObject(alignment)) return;

    const checks = [];
    if (isObject(alignment.curbDistance)) {
        checkCurbDistance(alignment.curbDistance, attempt, violations, checks);
    }
    if (isObject(alignment.bayCentering)) {
        checkOffsetRule(
            alignment.bayCentering,
            attempt,
            ['bayLateralOffset', 'lateralOffset'],
            'bay-lateral-offset',
            'attempt.bayLateralOffset',
            violations,
            checks
        );
    }
    if (isObject(alignment.gapCentering)) {
        checkOffsetRule(
            alignment.gapCentering,
            attempt,
            ['gapLongitudinalOffset', 'longitudinalOffset'],
            'gap-longitudinal-offset',
            'attempt.gapLongitudinalOffset',
            violations,
            checks
        );
    }
    if (isObject(alignment.frontBoundaryClearance)) {
        checkFrontBoundaryClearance(alignment.frontBoundaryClearance, attempt, violations, checks);
    }
    if (isObject(alignment.rearBoundaryClearance)) {
        checkRearBoundaryClearance(alignment.rearBoundaryClearance, attempt, violations, checks);
    }
    if (isObject(alignment.angleHeadingMatch)) {
        checkOffsetRule(
            alignment.angleHeadingMatch,
            attempt,
            ['angleHeadingError'],
            'angle-heading-error',
            'attempt.angleHeadingError',
            violations,
            checks
        );
    }
    if (isObject(alignment.parallelHeading)) {
        checkOffsetRule(
            alignment.parallelHeading,
            attempt,
            ['parallelHeadingError'],
            'parallel-heading-error',
            'attempt.parallelHeadingError',
            violations,
            checks
        );
    }

    breakdown.alignment = {
        checked: checks.length > 0,
        checks,
    };
}

function feedbackForViolations(lesson, violations) {
    const rules = Array.isArray(lesson.feedbackRules) ? lesson.feedbackRules : [];
    const byCode = new Map();
    for (const violation of violations) {
        const triggers = [violation.code, ...(Array.isArray(violation.feedbackTriggers) ? violation.feedbackTriggers : [])];
        for (const trigger of triggers) {
            if (!byCode.has(trigger)) {
                byCode.set(trigger, []);
            }
            byCode.get(trigger).push(violation);
        }
    }

    return rules
        .filter(rule => rule?.trigger && byCode.has(rule.trigger))
        .map(rule => {
            const matches = byCode.get(rule.trigger);
            const severity = matches.some(match => match.severity === 'serious') ? 'serious' : 'minor';
            return {
                id: rule.id,
                trigger: rule.trigger,
                message: rule.message,
                severity,
            };
        });
}

function classifyAttempt(lesson, violations, breakdown) {
    const minorFaults = violations.filter(violation => violation.severity === 'minor').length;
    const seriousFaults = violations.filter(violation => violation.severity === 'serious').length;
    const classification = lesson.scoringRubric?.classification ?? {};
    const passMaxMinorFaults = isFiniteNumber(classification.passMaxMinorFaults)
        ? classification.passMaxMinorFaults
        : 0;
    const minorFaultMaxScore = isFiniteNumber(classification.minorFaultMaxScore)
        ? classification.minorFaultMaxScore
        : MAX_SCORE - MINOR_FAULT_PENALTY;
    const seriousFailureScore = isFiniteNumber(classification.seriousFailureScore)
        ? classification.seriousFailureScore
        : 0;

    let label = 'pass';
    let passed = true;
    let total = MAX_SCORE;

    if (seriousFaults > 0 || minorFaults > passMaxMinorFaults) {
        label = 'serious';
        passed = false;
        total = seriousFailureScore;
    } else if (minorFaults > 0) {
        label = 'minor';
        total = Math.min(MAX_SCORE - minorFaults * MINOR_FAULT_PENALTY, minorFaultMaxScore);
    }

    return {
        passed,
        classification: label,
        score: {
            total,
            max: MAX_SCORE,
            minorFaults,
            seriousFaults,
            breakdown,
        },
        violations,
        feedback: feedbackForViolations(lesson, violations),
    };
}

function validateAttemptShape(lesson, attempt, violations, breakdown) {
    if (!isObject(attempt)) {
        addInvalid(violations, 'attempt', 'attempt must be an object');
        return false;
    }

    let valid = hasFinitePose(attempt.finalPose, 'attempt.finalPose', violations);
    valid = optionalNumber(attempt.maxSpeedKmh, 'attempt.maxSpeedKmh', violations) && valid;
    valid = optionalNumber(attempt.corrections, 'attempt.corrections', violations) && valid;
    valid = optionalNumber(attempt.harshInputCount, 'attempt.harshInputCount', violations) && valid;
    valid = optionalNumber(attempt.curbDistance, 'attempt.curbDistance', violations) && valid;
    valid = optionalNumber(attempt.bayLateralOffset, 'attempt.bayLateralOffset', violations) && valid;
    valid = optionalNumber(attempt.lateralOffset, 'attempt.lateralOffset', violations) && valid;
    valid = optionalNumber(attempt.gapLongitudinalOffset, 'attempt.gapLongitudinalOffset', violations) && valid;
    valid = optionalNumber(attempt.longitudinalOffset, 'attempt.longitudinalOffset', violations) && valid;
    valid = optionalNumber(attempt.frontBoundaryClearance, 'attempt.frontBoundaryClearance', violations) && valid;
    valid = optionalNumber(attempt.rearBoundaryClearance, 'attempt.rearBoundaryClearance', violations) && valid;
    valid = optionalNumber(attempt.angleHeadingError, 'attempt.angleHeadingError', violations) && valid;
    valid = optionalNumber(attempt.parallelHeadingError, 'attempt.parallelHeadingError', violations) && valid;
    valid = optionalArray(attempt.contacts, 'attempt.contacts', violations) && valid;
    valid = optionalArray(attempt.boundaryCrossings, 'attempt.boundaryCrossings', violations) && valid;
    valid = optionalObservationChecks(attempt.observationChecks, 'attempt.observationChecks', violations) && valid;

    if (!hasFiniteGoalZone(lesson.scenario?.goalZone, violations)) {
        valid = false;
    }

    if (!valid) {
        breakdown.finalPosition = { checked: false };
        breakdown.heading = { checked: false };
    }

    return valid;
}

/**
 * Score a parking simulator attempt against a lesson's scenario and rubric.
 *
 * The scorer is deliberately pure: it only reads the plain lesson and attempt
 * objects supplied by the caller and never reaches into DOM, Three.js, Cannon,
 * or global simulator state.
 */
export function scoreParkingAttempt(lesson, attempt = {}) {
    const violations = [];
    const breakdown = createEmptyBreakdown();

    if (!isObject(lesson)) {
        addViolation(violations, 'invalid-lesson', 'serious', 'lesson must be an object', 'lesson');
        return invalidResult(violations, breakdown);
    }

    if (!validateAttemptShape(lesson, attempt, violations, breakdown)) {
        return invalidResult(violations, breakdown);
    }

    checkFinalPosition(lesson, attempt, violations, breakdown);
    checkHeading(lesson, attempt, violations, breakdown);
    checkAlignment(lesson, attempt, violations, breakdown);
    checkContacts(lesson, attempt, violations, breakdown);
    checkBoundaryCrossings(lesson, attempt, violations, breakdown);
    checkSpeedControl(lesson, attempt, violations, breakdown);
    checkCorrections(lesson, attempt, violations, breakdown);
    checkObservations(lesson, attempt, violations, breakdown);

    return classifyAttempt(lesson, violations, breakdown);
}

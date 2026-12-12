/**
 * Shared longitudinal spacing policy for authored set-piece encounters.
 * Clearance is symmetric: the stricter spacing requirement of either
 * encounter type applies, regardless of which one is being spawned first.
 */
export const ENCOUNTER_MIN_SPACING = Object.freeze({
  'rotating-gate': 26,
  'laser-barrier': 30,
  'rotating-turbine': 34,
  'closing-wall': 38
});

export function canSpawnEncounter(system, candidateZ, candidateType) {
  if (!system || !Array.isArray(system.active)) {
    throw new TypeError('A valid obstacle system is required');
  }
  if (!Number.isFinite(candidateZ)) {
    throw new RangeError('Candidate position must be finite');
  }
  const candidateSpacing = ENCOUNTER_MIN_SPACING[candidateType];
  if (!Number.isFinite(candidateSpacing)) {
    throw new RangeError('Unknown encounter type');
  }

  let blockingObstacle = null;
  let nearestDistance = Infinity;
  let requiredSpacing = candidateSpacing;
  for (const obstacle of system.active) {
    if (obstacle.status !== 'active') continue;
    if (!Number.isFinite(obstacle.z)) {
      throw new RangeError('Active obstacle positions must be finite');
    }
    const distance = Math.abs(obstacle.z - candidateZ);
    const existingSpacing = ENCOUNTER_MIN_SPACING[obstacle.type] ?? 0;
    const required = Math.max(candidateSpacing, existingSpacing);
    if (distance < required && distance < nearestDistance) {
      blockingObstacle = obstacle;
      nearestDistance = distance;
      requiredSpacing = required;
    }
  }

  return {
    allowed: blockingObstacle === null,
    blockingObstacle,
    distance: nearestDistance,
    requiredSpacing
  };
}

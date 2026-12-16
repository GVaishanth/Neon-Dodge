export const LINK_PROGRESS_DISTANCE = 6000;

export const PROGRESSION_TIERS = Object.freeze([
  Object.freeze({ id: 'handshake', label: 'HANDSHAKE', startDistance: 0, speedMultiplier: 1, spawnRateMultiplier: 1 }),
  Object.freeze({ id: 'routing', label: 'ROUTING', startDistance: 1200, speedMultiplier: 1.04, spawnRateMultiplier: 1.07 }),
  Object.freeze({ id: 'traffic', label: 'TRAFFIC', startDistance: 2400, speedMultiplier: 1.08, spawnRateMultiplier: 1.14 }),
  Object.freeze({ id: 'overdrive', label: 'OVERDRIVE', startDistance: 3600, speedMultiplier: 1.12, spawnRateMultiplier: 1.21 }),
  Object.freeze({ id: 'core-link', label: 'CORE LINK', startDistance: 4800, speedMultiplier: 1.16, spawnRateMultiplier: 1.28 })
]);

const clamp01 = value => Math.max(0, Math.min(1, value));
const lerp = (start, end, amount) => start + (end - start) * amount;

export function getProgressionState(distance) {
  if (!Number.isFinite(distance) || distance < 0) {
    throw new RangeError('Progression distance must be a finite, non-negative number');
  }

  const boundedDistance = Math.min(distance, LINK_PROGRESS_DISTANCE);
  let tierIndex = 0;
  for (let index = 1; index < PROGRESSION_TIERS.length; index += 1) {
    if (boundedDistance < PROGRESSION_TIERS[index].startDistance) break;
    tierIndex = index;
  }

  const tier = PROGRESSION_TIERS[tierIndex];
  const nextTier = PROGRESSION_TIERS[tierIndex + 1] ?? null;
  const tierEnd = nextTier?.startDistance ?? LINK_PROGRESS_DISTANCE;
  const tierProgress = clamp01((boundedDistance - tier.startDistance) / (tierEnd - tier.startDistance));
  const speedMultiplier = nextTier
    ? lerp(tier.speedMultiplier, nextTier.speedMultiplier, tierProgress)
    : tier.speedMultiplier;
  const spawnRateMultiplier = nextTier
    ? lerp(tier.spawnRateMultiplier, nextTier.spawnRateMultiplier, tierProgress)
    : tier.spawnRateMultiplier;

  return {
    distance: boundedDistance,
    tier,
    tierIndex,
    tierProgress,
    speedMultiplier,
    spawnRateMultiplier,
    nextTierDistance: nextTier?.startDistance ?? null,
    distanceToNextTier: nextTier ? Math.max(0, nextTier.startDistance - boundedDistance) : 0
  };
}

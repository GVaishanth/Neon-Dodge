export const MAX_INTEGRITY = 100;
export const DAMAGE_COOLDOWN = 1.15;
export const COMBO_WINDOW = 3.2;
export const NEAR_MISS_CLEARANCE = 1.35;
export const MAX_COMBO_MULTIPLIER = 5;

export function createGameplayState() {
  return {
    integrity: MAX_INTEGRITY,
    damageCooldown: 0,
    combo: 0,
    multiplier: 1,
    comboRemaining: 0,
    nearMisses: 0,
    damageEvents: 0
  };
}

/** Advance cooldowns and expire a combo when the player stops chaining events. */
export function tickGameplayState(state, deltaTime) {
  if (!Number.isFinite(deltaTime) || deltaTime <= 0) return state;
  const dt = Math.min(deltaTime, 0.25);
  state.damageCooldown = Math.max(0, state.damageCooldown - dt);
  if (state.comboRemaining > 0) {
    state.comboRemaining = Math.max(0, state.comboRemaining - dt);
    if (state.comboRemaining === 0) {
      state.combo = 0;
      state.multiplier = 1;
    }
  }
  return state;
}

/**
 * Apply damage once per short impact window, clamp integrity to zero,
 * and break the current score combo. Returns an explicit result for the game.
 */
export function applyDamage(state, amount, cooldown = DAMAGE_COOLDOWN) {
  if (!Number.isFinite(amount) || amount < 0) {
    throw new RangeError('Damage must be a finite non-negative number');
  }
  if (!Number.isFinite(cooldown) || cooldown < 0) {
    throw new RangeError('Damage cooldown must be a finite non-negative number');
  }
  if (amount === 0 || state.integrity <= 0 || state.damageCooldown > 0) {
    return {
      applied: 0,
      integrity: state.integrity,
      destroyed: state.integrity <= 0,
      ignored: true
    };
  }

  const before = state.integrity;
  state.integrity = Math.max(0, Math.min(MAX_INTEGRITY, before) - amount);
  const applied = before - state.integrity;
  state.damageEvents += 1;
  state.damageCooldown = cooldown;
  state.combo = 0;
  state.multiplier = 1;
  state.comboRemaining = 0;

  return {
    applied,
    integrity: state.integrity,
    destroyed: state.integrity <= 0,
    ignored: false
  };
}

/** Add a score event to the current chain and return its multiplied reward. */
export function awardComboReward(state, basePoints, kind = 'near-miss') {
  if (!Number.isFinite(basePoints) || basePoints < 0) {
    throw new RangeError('Combo reward must be a finite non-negative number');
  }
  state.combo += 1;
  state.comboRemaining = COMBO_WINDOW;
  state.multiplier = Math.min(
    MAX_COMBO_MULTIPLIER,
    1 + Math.floor((state.combo - 1) / 2) * 0.5
  );
  if (kind === 'near-miss') state.nearMisses += 1;

  return {
    points: Math.round(basePoints * state.multiplier),
    combo: state.combo,
    multiplier: state.multiplier,
    kind
  };
}

/**
 * Estimate the open gap between two axis-aligned projected footprints.
 * A positive result is a miss (not overlap); zero means their projections touch.
 */
export function measureNearMiss({
  dx,
  dy,
  playerHalfWidth,
  playerHalfHeight,
  obstacleHalfWidth,
  obstacleHalfHeight
}) {
  const values = [dx, dy, playerHalfWidth, playerHalfHeight, obstacleHalfWidth, obstacleHalfHeight];
  if (!values.every(Number.isFinite) ||
      playerHalfWidth < 0 || playerHalfHeight < 0 ||
      obstacleHalfWidth < 0 || obstacleHalfHeight < 0) {
    throw new RangeError('Near-miss dimensions and offsets must be finite and non-negative where applicable');
  }
  const gapX = Math.max(0, Math.abs(dx) - playerHalfWidth - obstacleHalfWidth);
  const gapY = Math.max(0, Math.abs(dy) - playerHalfHeight - obstacleHalfHeight);
  return Math.hypot(gapX, gapY);
}

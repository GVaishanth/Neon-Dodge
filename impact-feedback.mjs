export const IMPACT_FEEDBACK_LEVELS = Object.freeze({
  light: Object.freeze({ intensity: 0.2, duration: 0.22 }),
  medium: Object.freeze({ intensity: 0.34, duration: 0.32 }),
  heavy: Object.freeze({ intensity: 0.5, duration: 0.44 })
});

export function createImpactFeedback() {
  return { severity: 'light', intensity: 0, peakIntensity: 0, remaining: 0, duration: 0 };
}

/** Start a brief visual response for damage already accepted by gameplay. */
export function triggerImpactFeedback(state, damage) {
  if (!Number.isFinite(damage) || damage < 0) {
    throw new RangeError('Impact damage must be a finite non-negative number');
  }
  if (damage === 0) return state;

  const severity = damage >= 32 ? 'heavy' : damage >= 24 ? 'medium' : 'light';
  const profile = IMPACT_FEEDBACK_LEVELS[severity];
  state.severity = severity;
  state.peakIntensity = Math.max(state.intensity, profile.intensity);
  state.intensity = state.peakIntensity;
  state.duration = profile.duration;
  state.remaining = profile.duration;
  return state;
}

/** Fade the overlay using simulation time, independent of display refresh rate. */
export function tickImpactFeedback(state, deltaTime) {
  if (!Number.isFinite(deltaTime) || deltaTime <= 0) {
    return { severity: state.severity, intensity: state.intensity, remaining: state.remaining };
  }
  state.remaining = Math.max(0, state.remaining - deltaTime);
  state.intensity = state.duration > 0
    ? (state.remaining / state.duration) * state.peakIntensity
    : 0;
  if (state.remaining === 0) state.intensity = 0;
  return { severity: state.severity, intensity: state.intensity, remaining: state.remaining };
}

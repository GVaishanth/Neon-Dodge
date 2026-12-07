export const FLIGHT_LIMITS = Object.freeze({
  pitch: Object.freeze({ maxAngle: 0.32, maxVelocity: 1.3, acceleration: 6.0, damping: 6.0, recenter: 9.0 }),
  yaw: Object.freeze({ maxAngle: 0.32, maxVelocity: 1.3, acceleration: 6.0, damping: 6.0, recenter: 9.0 }),
  roll: Object.freeze({ maxAngle: 0.85, maxVelocity: 1.7, acceleration: 7.0, damping: 6.0, recenter: 8.0 })
});

export function createFlightState() {
  return {
    pitch: 0, yaw: 0, roll: 0,
    pitchVelocity: 0, yawVelocity: 0, rollVelocity: 0
  };
}

/**
 * Integrates the envelope's flight attitude. Each axis has input acceleration,
 * angular damping, and an automatic return-to-neutral spring. The spring keeps
 * a brief key press from leaving the packet pointed at a wall indefinitely.
 */
export function stepFlight(state, input, deltaTime, limits = FLIGHT_LIMITS) {
  if (!Number.isFinite(deltaTime) || deltaTime <= 0) return state;
  const dt = Math.min(deltaTime, 0.05);

  for (const axis of ['pitch', 'yaw', 'roll']) {
    const tuning = limits[axis];
    const velocityKey = `${axis}Velocity`;
    const command = Math.max(-1, Math.min(1, Number(input[axis]) || 0));
    let velocity = state[velocityKey];

    // Input torque steers; the spring and angular damping self-level on release.
    const acceleration = command * tuning.acceleration -
      state[axis] * tuning.recenter -
      velocity * tuning.damping;
    velocity += acceleration * dt;
    velocity = Math.max(-tuning.maxVelocity, Math.min(tuning.maxVelocity, velocity));

    let angle = state[axis] + velocity * dt;
    if (angle > tuning.maxAngle) {
      angle = tuning.maxAngle;
      velocity = Math.min(0, velocity);
    } else if (angle < -tuning.maxAngle) {
      angle = -tuning.maxAngle;
      velocity = Math.max(0, velocity);
    }

    state[axis] = angle;
    state[velocityKey] = velocity;
  }
  return state;
}

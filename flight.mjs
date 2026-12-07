export const FLIGHT_LIMITS = Object.freeze({
  pitch: Object.freeze({ maxAngle: 0.5, maxVelocity: 1.25, acceleration: 3.0, damping: 3.4 }),
  yaw: Object.freeze({ maxAngle: 0.5, maxVelocity: 1.35, acceleration: 3.2, damping: 3.2 }),
  roll: Object.freeze({ maxAngle: 0.95, maxVelocity: 1.8, acceleration: 4.0, damping: 3.0 })
});

export function createFlightState() {
  return {
    pitch: 0, yaw: 0, roll: 0,
    pitchVelocity: 0, yawVelocity: 0, rollVelocity: 0
  };
}

/** Integrates smooth angular flight controls with acceleration, drag and limits. */
export function stepFlight(state, input, deltaTime, limits = FLIGHT_LIMITS) {
  if (!Number.isFinite(deltaTime) || deltaTime <= 0) return state;
  const dt = Math.min(deltaTime, 0.05);

  for (const axis of ['pitch', 'yaw', 'roll']) {
    const tuning = limits[axis];
    const velocityKey = `${axis}Velocity`;
    const command = Math.max(-1, Math.min(1, Number(input[axis]) || 0));
    let velocity = state[velocityKey] + command * tuning.acceleration * dt;
    velocity *= Math.exp(-tuning.damping * dt);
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

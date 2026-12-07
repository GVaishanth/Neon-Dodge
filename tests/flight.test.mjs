import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightState, stepFlight, FLIGHT_LIMITS } from '../flight.mjs';

test('flight controls start level and neutral', () => {
  assert.deepEqual(createFlightState(), {
    pitch: 0, yaw: 0, roll: 0,
    pitchVelocity: 0, yawVelocity: 0, rollVelocity: 0
  });
});

test('holding pitch input smoothly changes pitch instead of snapping', () => {
  const state = createFlightState();
  stepFlight(state, { pitch: 1 }, 1 / 60);
  assert.ok(state.pitch > 0);
  assert.ok(state.pitch < 0.02);
});

test('releasing controls damps angular velocity', () => {
  const state = createFlightState();
  for (let i = 0; i < 20; i += 1) stepFlight(state, { yaw: 1 }, 1 / 60);
  const velocityBeforeRelease = Math.abs(state.yawVelocity);
  for (let i = 0; i < 20; i += 1) stepFlight(state, {}, 1 / 60);
  assert.ok(Math.abs(state.yawVelocity) < velocityBeforeRelease);
});

test('pitch, yaw and roll stay inside their independent angle limits', () => {
  const state = createFlightState();
  for (let i = 0; i < 1200; i += 1) {
    stepFlight(state, { pitch: 1, yaw: -1, roll: 1 }, 1 / 60);
  }
  for (const axis of ['pitch', 'yaw', 'roll']) {
    assert.ok(Math.abs(state[axis]) <= FLIGHT_LIMITS[axis].maxAngle);
  }
});

test('zero or invalid time does not mutate flight state', () => {
  const state = createFlightState();
  const before = { ...state };
  stepFlight(state, { pitch: 1, yaw: 1, roll: 1 }, 0);
  assert.deepEqual(state, before);
  stepFlight(state, { pitch: 1 }, Number.NaN);
  assert.deepEqual(state, before);
});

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

test('releasing controls brings pitch and heading back toward level', () => {
  const state = createFlightState();
  for (let i = 0; i < 60; i += 1) stepFlight(state, { pitch: 1, yaw: -1 }, 1 / 60);
  const pitchBeforeRelease = Math.abs(state.pitch);
  const yawBeforeRelease = Math.abs(state.yaw);
  assert.ok(pitchBeforeRelease > 0.1);
  assert.ok(yawBeforeRelease > 0.1);

  for (let i = 0; i < 90; i += 1) stepFlight(state, {}, 1 / 60);
  assert.ok(Math.abs(state.pitch) < pitchBeforeRelease * 0.2);
  assert.ok(Math.abs(state.yaw) < yawBeforeRelease * 0.2);
});

test('releasing roll also self-levels without changing the flight heading', () => {
  const state = createFlightState();
  for (let i = 0; i < 60; i += 1) stepFlight(state, { roll: 1 }, 1 / 60);
  const rollBeforeRelease = Math.abs(state.roll);
  assert.ok(rollBeforeRelease > 0.2);

  for (let i = 0; i < 90; i += 1) stepFlight(state, {}, 1 / 60);
  assert.ok(Math.abs(state.roll) < rollBeforeRelease * 0.2);
  assert.equal(state.pitch, 0);
  assert.equal(state.yaw, 0);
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

test('neutral inputs hold the packet close to its original heading', () => {
  const state = createFlightState();
  for (let i = 0; i < 360; i += 1) stepFlight(state, {}, 1 / 60);
  assert.ok(Math.abs(state.pitch) < 1e-9);
  assert.ok(Math.abs(state.yaw) < 1e-9);
  assert.ok(Math.abs(state.roll) < 1e-9);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createFlightState, stepFlight, FLIGHT_LIMITS } from '../flight.mjs';
import {
  createGameplayState,
  tickWallScrape
} from '../gameplay.mjs';

function runFlightAtRate(hz, input, seconds) {
  const state = createFlightState();
  const frames = Math.round(hz * seconds);
  for (let frame = 0; frame < frames; frame += 1) {
    stepFlight(state, input, 1 / hz);
  }
  return state;
}

test('flight response stays within a small frame-rate envelope at 30, 60 and 120 Hz', () => {
  const states = [30, 60, 120].map(hz => runFlightAtRate(hz, {
    pitch: 0.7, yaw: -0.55, roll: 0.8
  }, 1.5));

  for (const axis of ['pitch', 'yaw', 'roll']) {
    const values = states.map(state => state[axis]);
    assert.ok(values.every(Number.isFinite));
    assert.ok(values.every(value => Math.abs(value) <= FLIGHT_LIMITS[axis].maxAngle));
    assert.ok(Math.max(...values) - Math.min(...values) < 0.025,
      axis + ' response should not materially depend on refresh rate');
  }
});

test('flight axes self-level after a sustained steering input at common frame rates', () => {
  for (const hz of [30, 60, 120]) {
    const state = runFlightAtRate(hz, { pitch: 1, yaw: -1, roll: 1 }, 1.5);
    const beforeRelease = {
      pitch: Math.abs(state.pitch),
      yaw: Math.abs(state.yaw),
      roll: Math.abs(state.roll)
    };
    assert.ok(Object.values(beforeRelease).every(value => value > 0.1));

    const frames = Math.round(hz * 1.5);
    for (let frame = 0; frame < frames; frame += 1) {
      stepFlight(state, {}, 1 / hz);
    }

    for (const axis of ['pitch', 'yaw', 'roll']) {
      assert.ok(Math.abs(state[axis]) < beforeRelease[axis] * 0.2,
        axis + ' should substantially recenter after release');
    }
  }
});

test('wall scrape damage is deterministic for an equivalent one-second contact window', () => {
  const results = [30, 60, 120].map(hz => {
    const state = createGameplayState();
    let totalDamage = 0;
    for (let frame = 0; frame < hz; frame += 1) {
      const result = tickWallScrape(state, 1 / hz, true);
      totalDamage += result.damage;
    }
    return { integrity: state.integrity, scrapePercent: state.wallScrapePercent, totalDamage };
  });

  for (const result of results) {
    assert.ok(Math.abs(result.scrapePercent - 36) < 1e-9);
    assert.ok(result.totalDamage > 0);
    assert.ok(result.integrity < 100);
  }
  assert.ok(Math.max(...results.map(result => result.totalDamage)) -
    Math.min(...results.map(result => result.totalDamage)) < 0.01);
});

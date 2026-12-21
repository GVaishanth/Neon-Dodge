import test from 'node:test';
import assert from 'node:assert/strict';
import {
  LINK_PROGRESS_DISTANCE,
  PROGRESSION_TIERS,
  getProgressionState
} from '../progression.mjs';

test('progression defines five ordered tiers across the full link distance', () => {
  assert.deepEqual(PROGRESSION_TIERS.map(tier => tier.startDistance), [0, 1200, 2400, 3600, 4800]);
  assert.equal(LINK_PROGRESS_DISTANCE, 6000);
});

test('distance selects the correct tier at each boundary', () => {
  assert.equal(getProgressionState(0).tier.id, 'handshake');
  assert.equal(getProgressionState(1199.99).tier.id, 'handshake');
  assert.equal(getProgressionState(1200).tier.id, 'routing');
  assert.equal(getProgressionState(2400).tier.id, 'traffic');
  assert.equal(getProgressionState(3600).tier.id, 'overdrive');
  assert.equal(getProgressionState(4800).tier.id, 'core-link');
});

test('speed and spawn pressure increase continuously through each tier', () => {
  const start = getProgressionState(1200);
  const middle = getProgressionState(1800);
  const end = getProgressionState(2400);
  assert.equal(start.speedMultiplier, 1.04);
  assert.equal(end.speedMultiplier, 1.08);
  assert.ok(middle.speedMultiplier > start.speedMultiplier);
  assert.ok(middle.speedMultiplier < end.speedMultiplier);
  assert.ok(middle.spawnRateMultiplier > start.spawnRateMultiplier);
  assert.ok(middle.spawnRateMultiplier < end.spawnRateMultiplier);
});

test('tier progress and next-tier distance are bounded and accurate', () => {
  const state = getProgressionState(900);
  assert.equal(state.tierProgress, 0.75);
  assert.equal(state.nextTierDistance, 1200);
  assert.equal(state.distanceToNextTier, 300);
  assert.equal(getProgressionState(6000).tierProgress, 1);
  assert.equal(getProgressionState(6000).nextTierDistance, null);
});

test('progression clamps distances beyond the destination', () => {
  const state = getProgressionState(6500);
  assert.equal(state.distance, LINK_PROGRESS_DISTANCE);
  assert.equal(state.tier.id, 'core-link');
  assert.equal(state.tierProgress, 1);
});

test('invalid distances are rejected', () => {
  for (const distance of [-1, Number.NaN, Number.POSITIVE_INFINITY, '1200']) {
    assert.throws(() => getProgressionState(distance), RangeError);
  }
});

test('difficulty multipliers remain monotonic and bounded across the full route', () => {
  let previousSpeed = 0;
  let previousSpawn = 0;
  for (let distance = 0; distance <= LINK_PROGRESS_DISTANCE; distance += 10) {
    const state = getProgressionState(distance);
    assert.ok(state.speedMultiplier >= previousSpeed, 'speed must not decrease');
    assert.ok(state.spawnRateMultiplier >= previousSpawn, 'spawn pressure must not decrease');
    assert.ok(state.speedMultiplier <= 1.16);
    assert.ok(state.spawnRateMultiplier <= 1.28);
    assert.ok(state.tierProgress >= 0 && state.tierProgress <= 1);
    previousSpeed = state.speedMultiplier;
    previousSpawn = state.spawnRateMultiplier;
  }
});

test('progression remains continuous immediately around every tier boundary', () => {
  for (const boundary of [1200, 2400, 3600, 4800]) {
    const before = getProgressionState(boundary - 0.001);
    const at = getProgressionState(boundary);
    assert.ok(Math.abs(at.speedMultiplier - before.speedMultiplier) < 0.00001);
    assert.ok(Math.abs(at.spawnRateMultiplier - before.spawnRateMultiplier) < 0.00001);
  }
});

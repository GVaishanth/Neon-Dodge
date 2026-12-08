import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_INTEGRITY,
  DAMAGE_COOLDOWN,
  COMBO_WINDOW,
  NEAR_MISS_CLEARANCE,
  createGameplayState,
  tickGameplayState,
  applyDamage,
  awardComboReward,
  measureNearMiss
} from '../gameplay.mjs';

test('new run starts with full envelope integrity and no active combo', () => {
  const state = createGameplayState();
  assert.equal(state.integrity, MAX_INTEGRITY);
  assert.equal(state.combo, 0);
  assert.equal(state.multiplier, 1);
  assert.equal(state.damageCooldown, 0);
  assert.equal(state.comboRemaining, 0);
});

test('damage reduces integrity and breaks an active combo', () => {
  const state = createGameplayState();
  awardComboReward(state, 60);
  const result = applyDamage(state, 25);
  assert.equal(result.applied, 25);
  assert.equal(result.integrity, 75);
  assert.equal(result.destroyed, false);
  assert.equal(state.combo, 0);
  assert.equal(state.multiplier, 1);
  assert.equal(state.damageCooldown, DAMAGE_COOLDOWN);
});

test('damage cannot reduce integrity below zero and reports destruction', () => {
  const state = createGameplayState();
  const result = applyDamage(state, 250);
  assert.equal(result.applied, MAX_INTEGRITY);
  assert.equal(result.integrity, 0);
  assert.equal(result.destroyed, true);
});

test('damage cooldown prevents repeated damage during one impact window', () => {
  const state = createGameplayState();
  applyDamage(state, 20);
  const blocked = applyDamage(state, 30);
  assert.equal(blocked.applied, 0);
  assert.equal(blocked.ignored, true);
  assert.equal(state.integrity, 80);

  tickGameplayState(state, DAMAGE_COOLDOWN + 0.01);
  const nextHit = applyDamage(state, 30);
  assert.equal(nextHit.applied, 30);
  assert.equal(state.integrity, 50);
});

test('invalid damage and cooldown values are rejected', () => {
  const state = createGameplayState();
  assert.throws(() => applyDamage(state, -1), RangeError);
  assert.throws(() => applyDamage(state, Number.NaN), RangeError);
  assert.throws(() => applyDamage(state, 10, -0.1), RangeError);
});

test('near-miss and core rewards increase the combo multiplier in steps', () => {
  const state = createGameplayState();
  assert.deepEqual(awardComboReward(state, 60), {
    points: 60, combo: 1, multiplier: 1, kind: 'near-miss'
  });
  assert.equal(awardComboReward(state, 60).points, 60);
  const third = awardComboReward(state, 60);
  assert.equal(third.multiplier, 1.5);
  assert.equal(third.points, 90);
  const core = awardComboReward(state, 150, 'core');
  assert.equal(core.multiplier, 1.5);
  assert.equal(core.points, 225);
  assert.equal(state.nearMisses, 3);
});

test('combo multiplier is capped at five times', () => {
  const state = createGameplayState();
  let reward;
  for (let i = 0; i < 40; i += 1) reward = awardComboReward(state, 100);
  assert.equal(reward.multiplier, 5);
  assert.equal(state.multiplier, 5);
});

test('combo expires after its timing window without altering integrity', () => {
  const state = createGameplayState();
  awardComboReward(state, 50);
  tickGameplayState(state, COMBO_WINDOW - 0.1);
  assert.equal(state.combo, 1);
  tickGameplayState(state, 0.2);
  assert.equal(state.combo, 0);
  assert.equal(state.multiplier, 1);
  assert.equal(state.integrity, MAX_INTEGRITY);
});

test('invalid and zero deltas do not advance timers', () => {
  const state = createGameplayState();
  state.damageCooldown = 1;
  state.comboRemaining = 1;
  tickGameplayState(state, 0);
  tickGameplayState(state, Number.NaN);
  assert.equal(state.damageCooldown, 1);
  assert.equal(state.comboRemaining, 1);
});

test('near-miss distance is measured from the projected envelope and obstacle footprints', () => {
  const gap = measureNearMiss({
    dx: 2.0,
    dy: 0.5,
    playerHalfWidth: 1,
    playerHalfHeight: 0.5,
    obstacleHalfWidth: 0.7,
    obstacleHalfHeight: 0.4
  });
  assert.ok(Math.abs(gap - 0.3) < 1e-12);
  assert.ok(gap < NEAR_MISS_CLEARANCE);
});

test('overlapping projected footprints have zero miss clearance', () => {
  const gap = measureNearMiss({
    dx: 0.8,
    dy: 0.2,
    playerHalfWidth: 1,
    playerHalfHeight: 0.5,
    obstacleHalfWidth: 0.7,
    obstacleHalfHeight: 0.4
  });
  assert.equal(gap, 0);
});

test('invalid near-miss dimensions are rejected', () => {
  assert.throws(() => measureNearMiss({
    dx: 0, dy: 0, playerHalfWidth: -1, playerHalfHeight: 0.5,
    obstacleHalfWidth: 0.5, obstacleHalfHeight: 0.5
  }), RangeError);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import {
  RUN_MILESTONES,
  RUN_ACHIEVEMENTS,
  createRunProgressState,
  recordRunEvent,
  advanceRunProgress,
  finishRunProgress,
  getRunProgressView,
  getRunAchievements
} from '../run-progress.mjs';

test('defines five ordered route milestones across the 6 km link', () => {
  assert.deepEqual(RUN_MILESTONES.map(item => item.distance), [1200, 2400, 3600, 4800, 6000]);
});

test('distance milestones unlock once and in order', () => {
  const state = createRunProgressState();
  assert.deepEqual(advanceRunProgress(state, 1199, 100).newMilestones, []);
  assert.equal(advanceRunProgress(state, 1200, 100).newMilestones[0].id, 'routing');
  assert.equal(advanceRunProgress(state, 2500, 100).newMilestones.length, 1);
  assert.deepEqual(state.milestones, ['routing', 'traffic']);
  assert.equal(advanceRunProgress(state, 2400, 100).newMilestones.length, 0);
});

test('clean-link achievement requires full integrity at the first checkpoint', () => {
  const clean = createRunProgressState();
  assert.deepEqual(advanceRunProgress(clean, 1200, 100).newlyUnlocked.map(item => item.id), ['clean-link']);
  const damaged = createRunProgressState();
  assert.deepEqual(advanceRunProgress(damaged, 1200, 99).newlyUnlocked, []);
});

test('core achievements unlock at one and ten collections', () => {
  const state = createRunProgressState();
  assert.deepEqual(recordRunEvent(state, { type: 'core' }).map(item => item.id), ['first-signal']);
  for (let index = 1; index < 9; index += 1) recordRunEvent(state, { type: 'core' });
  assert.deepEqual(recordRunEvent(state, { type: 'core' }).map(item => item.id), ['core-collector']);
  assert.equal(state.coresCollected, 10);
});

test('near-miss and encounter achievements count only their own event types', () => {
  const state = createRunProgressState();
  for (let index = 0; index < 4; index += 1) recordRunEvent(state, { type: 'near-miss' });
  assert.deepEqual(recordRunEvent(state, { type: 'near-miss' }).map(item => item.id), ['needle-threader']);
  for (let index = 0; index < 4; index += 1) recordRunEvent(state, { type: 'encounter-clear' });
  assert.deepEqual(recordRunEvent(state, { type: 'encounter-clear' }).map(item => item.id), ['hazard-navigator']);
});

test('full-link unlocks only after the full route is reached and completed', () => {
  const state = createRunProgressState();
  assert.deepEqual(finishRunProgress(state, false), []);
  assert.deepEqual(finishRunProgress(state, true), []);
  advanceRunProgress(state, 6000, 75);
  assert.deepEqual(finishRunProgress(state, true).map(item => item.id), ['full-link']);
  assert.deepEqual(finishRunProgress(state, true), []);
});

test('active objective advances as each run challenge is completed', () => {
  const state = createRunProgressState();
  assert.equal(getRunProgressView(state).label, 'COLLECT DATA CORES');
  for (let index = 0; index < 10; index += 1) recordRunEvent(state, { type: 'core' });
  assert.equal(getRunProgressView(state).label, 'THREAD NEAR MISSES');
  assert.equal(getRunProgressView(state).progress, 0);
});

test('run summary exposes only unlocked achievements', () => {
  const state = createRunProgressState();
  recordRunEvent(state, { type: 'core' });
  assert.deepEqual(getRunAchievements(state).map(item => item.title), ['FIRST SIGNAL']);
  assert.equal(RUN_ACHIEVEMENTS.length, 6);
});

test('rejects invalid progress input and unsupported events', () => {
  const state = createRunProgressState();
  assert.throws(() => advanceRunProgress(state, -1, 100), RangeError);
  assert.throws(() => advanceRunProgress(state, 100, 101), RangeError);
  assert.throws(() => recordRunEvent(state, { type: 'damage' }), TypeError);
});

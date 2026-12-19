import test from 'node:test';
import assert from 'node:assert/strict';
import { createRunProgressState, advanceRunProgress, recordRunEvent, finishRunProgress } from '../run-progress.mjs';
import { getRunSummary } from '../run-summary.mjs';

test('run summary captures score, distance, integrity and run event totals', () => {
  const state = createRunProgressState();
  advanceRunProgress(state, 2400, 82);
  recordRunEvent(state, { type: 'core' });
  recordRunEvent(state, { type: 'near-miss' });
  recordRunEvent(state, { type: 'encounter-clear' });
  const summary = getRunSummary(state, 987.9);
  assert.equal(summary.score, 987);
  assert.equal(summary.distance, 2400);
  assert.equal(summary.integrity, 82);
  assert.equal(summary.cores, 1);
  assert.equal(summary.nearMisses, 1);
  assert.equal(summary.encounters, 1);
  assert.equal(summary.checkpoints, 2);
  assert.equal(summary.achievementsEarned, 1);
  assert.equal(summary.achievementsTotal, 6);
});

test('summary exposes unlocked and locked achievement states in catalogue order', () => {
  const state = createRunProgressState();
  recordRunEvent(state, { type: 'core' });
  const summary = getRunSummary(state, 12);
  assert.equal(summary.achievements.length, 6);
  assert.equal(summary.achievements[0].id, 'first-signal');
  assert.equal(summary.achievements[0].unlocked, true);
  assert.equal(summary.achievements[1].unlocked, false);
});

test('completion state is represented only after finishing the full route', () => {
  const state = createRunProgressState();
  advanceRunProgress(state, 6000, 74);
  finishRunProgress(state, true);
  assert.equal(getRunSummary(state, 5000).completed, true);
});

test('rejects invalid summary inputs', () => {
  assert.throws(() => getRunSummary(null, 1), TypeError);
  assert.throws(() => getRunSummary(createRunProgressState(), -1), TypeError);
  assert.throws(() => getRunSummary(createRunProgressState(), NaN), TypeError);
});

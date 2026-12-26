import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createImpactFeedback,
  triggerImpactFeedback,
  tickImpactFeedback
} from '../impact-feedback.mjs';

test('impact feedback maps accepted damage to three visual severities', () => {
  const state = createImpactFeedback();
  triggerImpactFeedback(state, 18);
  assert.equal(state.severity, 'light');
  assert.equal(state.intensity, 0.2);
  triggerImpactFeedback(state, 24);
  assert.equal(state.severity, 'medium');
  assert.equal(state.intensity, 0.34);
  triggerImpactFeedback(state, 32);
  assert.equal(state.severity, 'heavy');
  assert.equal(state.intensity, 0.5);
});

test('zero damage does not trigger feedback and invalid damage is rejected', () => {
  const state = createImpactFeedback();
  triggerImpactFeedback(state, 0);
  assert.equal(state.intensity, 0);
  assert.throws(() => triggerImpactFeedback(state, -1), RangeError);
  assert.throws(() => triggerImpactFeedback(state, Number.NaN), RangeError);
});

test('impact feedback decays to zero according to elapsed simulation time', () => {
  const state = createImpactFeedback();
  triggerImpactFeedback(state, 32);
  const half = tickImpactFeedback(state, 0.22);
  assert.ok(Math.abs(half.intensity - 0.25) < 1e-12);
  const ended = tickImpactFeedback(state, 0.22);
  assert.equal(ended.intensity, 0);
  assert.equal(ended.remaining, 0);
});

test('a new impact refreshes feedback without lowering its visible peak', () => {
  const state = createImpactFeedback();
  triggerImpactFeedback(state, 32);
  tickImpactFeedback(state, 0.2);
  const before = state.intensity;
  triggerImpactFeedback(state, 24);
  assert.equal(state.intensity, Math.max(before, 0.34));
  assert.equal(state.severity, 'medium');
  assert.equal(state.remaining, 0.32);
});

test('non-positive or invalid frame deltas leave feedback unchanged', () => {
  const state = createImpactFeedback();
  triggerImpactFeedback(state, 24);
  const before = { ...state };
  tickImpactFeedback(state, 0);
  tickImpactFeedback(state, Number.NaN);
  assert.deepEqual(state, before);
});

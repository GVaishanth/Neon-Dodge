import assert from 'node:assert/strict';
import { test } from 'node:test';
import { getGraphicsProfile } from '../graphics-settings.mjs';

test('uses a balanced profile when device capability hints are unavailable', () => {
  const profile = getGraphicsProfile();

  assert.equal(profile.quality, 'balanced');
  assert.equal(profile.renderScale, 1.2);
  assert.ok(Object.isFrozen(profile));
});

test('selects the low-cost profile when data saving is enabled', () => {
  const profile = getGraphicsProfile({
    deviceMemory: 8,
    hardwareConcurrency: 8,
    devicePixelRatio: 1,
    saveData: true
  });

  assert.equal(profile.quality, 'low');
  assert.equal(profile.renderScale, 1);
  assert.ok(profile.bloomStrength < 0.4);
});

test('selects the low-cost profile for constrained devices', () => {
  assert.equal(getGraphicsProfile({ deviceMemory: 2, hardwareConcurrency: 8 }).quality, 'low');
  assert.equal(getGraphicsProfile({ deviceMemory: 8, hardwareConcurrency: 2 }).quality, 'low');
  assert.equal(getGraphicsProfile({ devicePixelRatio: 4 }).quality, 'low');
});

test('selects the high profile only when all high-capacity hints agree', () => {
  const profile = getGraphicsProfile({
    deviceMemory: 16,
    hardwareConcurrency: 12,
    devicePixelRatio: 1.5
  });

  assert.equal(profile.quality, 'high');
  assert.equal(profile.renderScale, 1.5);
  assert.ok(profile.bloomStrength > 0.5);
});

test('invalid capability hints fall back safely instead of producing invalid values', () => {
  const profile = getGraphicsProfile({
    deviceMemory: Number.NaN,
    hardwareConcurrency: -4,
    devicePixelRatio: Infinity
  });

  assert.equal(profile.quality, 'balanced');
  for (const value of Object.values(profile)) {
    if (typeof value === 'number') assert.ok(Number.isFinite(value) && value > 0);
  }
});

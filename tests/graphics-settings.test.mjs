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

test('rejects HDR bloom when no WebGL context is available', async () => {
  const { supportsHdrBloom } = await import('../graphics-settings.mjs');
  assert.equal(supportsHdrBloom(null), false);
  assert.equal(supportsHdrBloom({}), false);
});

test('requires the WebGL 2 floating-point color-buffer extension for HDR bloom', async () => {
  const { supportsHdrBloom } = await import('../graphics-settings.mjs');
  const supported = { getExtension: name => name === 'EXT_color_buffer_float' ? {} : null };
  const unsupported = { getExtension: () => null };

  assert.equal(supportsHdrBloom(supported), true);
  assert.equal(supportsHdrBloom(unsupported), false);
});

test('treats extension-query failures as an unsupported HDR path', async () => {
  const { supportsHdrBloom } = await import('../graphics-settings.mjs');
  assert.equal(supportsHdrBloom({ getExtension: () => { throw new Error('blocked'); } }), false);
});

test('selects tiered shadow-map budgets for low, balanced, and high profiles', () => {
  const low = getGraphicsProfile({ deviceMemory: 2, hardwareConcurrency: 8, devicePixelRatio: 1 });
  const balanced = getGraphicsProfile({ deviceMemory: 4, hardwareConcurrency: 4, devicePixelRatio: 1 });
  const high = getGraphicsProfile({ deviceMemory: 16, hardwareConcurrency: 12, devicePixelRatio: 1.5 });

  assert.equal(low.shadowMapSize, 512);
  assert.equal(balanced.shadowMapSize, 1024);
  assert.equal(high.shadowMapSize, 2048);
  assert.equal(low.shadowDistance, 28);
  assert.equal(balanced.shadowDistance, 34);
  assert.equal(high.shadowDistance, 38);
  assert.ok(low.shadowExtent <= balanced.shadowExtent);
  assert.ok(balanced.shadowExtent <= high.shadowExtent);
});

test('selects tiered procedural shader budgets without changing the profile quality contract', () => {
  const low = getGraphicsProfile({ deviceMemory: 2, hardwareConcurrency: 8, devicePixelRatio: 1 });
  const balanced = getGraphicsProfile({ deviceMemory: 4, hardwareConcurrency: 4, devicePixelRatio: 1 });
  const high = getGraphicsProfile({ deviceMemory: 16, hardwareConcurrency: 12, devicePixelRatio: 1.5 });

  assert.deepEqual(
    [low.proceduralDetailLevel, balanced.proceduralDetailLevel, high.proceduralDetailLevel],
    [0, 1, 2]
  );
  assert.ok(low.proceduralChannelIntensity < balanced.proceduralChannelIntensity);
  assert.ok(balanced.proceduralChannelIntensity < high.proceduralChannelIntensity);
  assert.ok(low.proceduralSurfaceIntensity < balanced.proceduralSurfaceIntensity);
  assert.ok(balanced.proceduralSurfaceIntensity < high.proceduralSurfaceIntensity);
  assert.ok(low.proceduralSpeed < balanced.proceduralSpeed);
  assert.ok(balanced.proceduralSpeed < high.proceduralSpeed);
  for (const profile of [low, balanced, high]) {
    for (const key of [
      'proceduralChannelIntensity',
      'proceduralSurfaceIntensity',
      'proceduralSpeed'
    ]) {
      assert.ok(Number.isFinite(profile[key]) && profile[key] > 0, key + ' should be finite and positive');
    }
  }
});

test('selects conservative Fresnel rim budgets for low, balanced, and high profiles', () => {
  const low = getGraphicsProfile({ deviceMemory: 2, hardwareConcurrency: 8, devicePixelRatio: 1 });
  const balanced = getGraphicsProfile({ deviceMemory: 4, hardwareConcurrency: 4, devicePixelRatio: 1 });
  const high = getGraphicsProfile({ deviceMemory: 16, hardwareConcurrency: 12, devicePixelRatio: 1.5 });

  assert.ok(low.fresnelRimIntensity < balanced.fresnelRimIntensity);
  assert.ok(balanced.fresnelRimIntensity < high.fresnelRimIntensity);
  assert.ok(low.fresnelRimPower > balanced.fresnelRimPower);
  assert.ok(balanced.fresnelRimPower > high.fresnelRimPower);
  for (const profile of [low, balanced, high]) {
    assert.ok(Number.isFinite(profile.fresnelRimIntensity) && profile.fresnelRimIntensity > 0);
    assert.ok(Number.isFinite(profile.fresnelRimPower) && profile.fresnelRimPower >= 1);
  }
});

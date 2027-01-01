import assert from 'node:assert/strict';
import { test } from 'node:test';
import { attachUvScrolling } from '../uv-scrolling.mjs';

function textureStub(offsetX = 0.25, offsetY = 0.4) {
  return {
    offset: { x: offsetX, y: offsetY },
    matrixUpdates: 0,
    updateMatrix() {
      this.matrixUpdates += 1;
    }
  };
}

test('scrolls a repeating texture by world distance without accumulating floating-point drift', () => {
  const texture = textureStub();
  const effect = attachUvScrolling(texture, {
    speed: 14,
    repeatDistance: 48,
    direction: -1
  });

  effect.setTime(0);
  assert.equal(texture.offset.x, 0.25);
  assert.equal(texture.offset.y, 0.4);

  effect.setTime(1);
  assert.ok(Math.abs(texture.offset.x - (1 - 14 / 48 + 0.25)) < 1e-12);

  effect.setTime(2);
  assert.ok(Math.abs(texture.offset.x - (1 - 28 / 48 + 0.25)) < 1e-12);

  const firstCycle = texture.offset.x;
  effect.setTime(2 + (48 / 14));
  assert.ok(Math.abs(texture.offset.x - firstCycle) < 1e-12);
  assert.equal(texture.matrixUpdates, 4);
});

test('supports reverse scrolling and preserves the initial texture offset', () => {
  const texture = textureStub(0.1, 0.8);
  const effect = attachUvScrolling(texture, {
    speed: 12,
    repeatDistance: 48,
    direction: 1
  });

  effect.setTime(1);
  assert.ok(Math.abs(texture.offset.x - 0.35) < 1e-12);
  assert.equal(texture.offset.y, 0.8);
});

test('ignores invalid elapsed times and accepts bounded speed updates', () => {
  const texture = textureStub();
  const effect = attachUvScrolling(texture, {
    speed: 12,
    repeatDistance: 48
  });

  effect.setTime(Number.NaN);
  effect.setTime(-1);
  effect.setTime(Infinity);
  assert.equal(texture.offset.x, 0.25);
  assert.equal(texture.matrixUpdates, 0);

  effect.setSpeed(24);
  effect.setTime(1);
  assert.ok(Math.abs(texture.offset.x - (1 - 0.5 + 0.25)) < 1e-12);

  effect.setSpeed(-2);
  effect.setTime(2);
  assert.ok(Math.abs(texture.offset.x - (1 - 1 + 0.25)) < 1e-12);
});

test('rejects incompatible texture objects and invalid scroll configuration', () => {
  assert.throws(
    () => attachUvScrolling({}),
    /requires a Three.js texture with an offset vector/
  );
  assert.throws(
    () => attachUvScrolling(textureStub(), { speed: -1 }),
    /scroll speed must be a finite non-negative number/
  );
  assert.throws(
    () => attachUvScrolling(textureStub(), { repeatDistance: 0 }),
    /repeat distance must be a finite positive number/
  );
  assert.throws(
    () => attachUvScrolling(textureStub(), { direction: 0 }),
    /scroll direction must be -1 or 1/
  );
});

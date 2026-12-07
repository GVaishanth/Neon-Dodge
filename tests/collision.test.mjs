import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_POV,
  CORE_HIT_RADIUS,
  playerAabb,
  packetAabb,
  aabbIntersects,
  rotatedBoxIntersectsAabb,
  sphereIntersectsAabb,
  clampToRadius
} from '../collision.mjs';

test('player POV box is centred at the camera station on the cable path', () => {
  const box = playerAabb({ x: 1.25, y: -0.5, z: 20 });
  assert.deepEqual(box.center, { x: 1.25, y: -0.5, z: 21.7 });
  assert.deepEqual(box.halfSize, {
    x: PLAYER_POV.halfWidth,
    y: PLAYER_POV.halfHeight,
    z: PLAYER_POV.halfDepth
  });
});

test('packet hitbox uses the exact packet body dimensions', () => {
  const box = packetAabb({ x: 2, y: 1, z: 30, w: 2, h: 1.2, d: 0.8 });
  assert.deepEqual(box.center, { x: 2, y: 1, z: 30 });
  assert.deepEqual(box.halfSize, { x: 1, y: 0.6, z: 0.4 });
});

test('AABBs register a collision when their faces touch', () => {
  const a = { center: { x: 0, y: 0, z: 0 }, halfSize: { x: 1, y: 1, z: 1 } };
  const b = { center: { x: 2, y: 0, z: 0 }, halfSize: { x: 1, y: 1, z: 1 } };
  assert.equal(aabbIntersects(a, b), true);
});

test('AABBs do not collide when separated on the horizontal axis', () => {
  const a = { center: { x: 0, y: 0, z: 0 }, halfSize: { x: 0.5, y: 0.5, z: 0.5 } };
  const b = { center: { x: 1.01, y: 0, z: 0 }, halfSize: { x: 0.5, y: 0.5, z: 0.5 } };
  assert.equal(aabbIntersects(a, b), false);
});

test('AABBs do not collide when packet depth has not reached the POV box', () => {
  const player = playerAabb({ x: 0, y: 0, z: 0 });
  const packet = packetAabb({ x: 0, y: 0, z: 5, w: 1, h: 1, d: 0.5 });
  assert.equal(aabbIntersects(player, packet), false);
});


test('rotated packet hitbox collides along its rotated long axis', () => {
  const player = {
    center: { x: 0.6, y: 0.6, z: 0 },
    halfSize: { x: 0.05, y: 0.05, z: 0.2 }
  };
  const packet = { x: 0, y: 0, z: 0, w: 2, h: 0.2, d: 0.4, rotationZ: Math.PI / 4 };
  assert.equal(rotatedBoxIntersectsAabb(player, packet), true);
});

test('rotated packet hitbox rejects a false collision in its broadphase corner', () => {
  const player = {
    center: { x: 0.7, y: -0.7, z: 0 },
    halfSize: { x: 0.05, y: 0.05, z: 0.2 }
  };
  const packet = { x: 0, y: 0, z: 0, w: 2, h: 0.2, d: 0.4, rotationZ: Math.PI / 4 };
  assert.equal(rotatedBoxIntersectsAabb(player, packet), false);
});

test('rotated packet hitbox rejects collisions outside packet depth', () => {
  const player = {
    center: { x: 0, y: 0, z: 1 },
    halfSize: { x: 0.5, y: 0.5, z: 0.2 }
  };
  const packet = { x: 0, y: 0, z: 0, w: 2, h: 2, d: 0.4, rotationZ: 0 };
  assert.equal(rotatedBoxIntersectsAabb(player, packet), false);
});

test('data core sphere collides with a face of the player box', () => {
  const box = playerAabb({ x: 0, y: 0, z: 0 });
  const sphere = { x: PLAYER_POV.halfWidth + CORE_HIT_RADIUS - 0.01, y: 0, z: 1.7 };
  assert.equal(sphereIntersectsAabb(sphere, CORE_HIT_RADIUS, box), true);
});

test('data core sphere does not collect when clearly outside the player box', () => {
  const box = playerAabb({ x: 0, y: 0, z: 0 });
  const sphere = { x: 2, y: 0, z: 1.7 };
  assert.equal(sphereIntersectsAabb(sphere, CORE_HIT_RADIUS, box), false);
});

test('movement clamping keeps the POV box centre inside the cable radius', () => {
  const clamped = clampToRadius(4, 4);
  assert.ok(Math.hypot(clamped.x, clamped.y) <= PLAYER_POV.maxCenterRadius + 1e-12);
});

test('movement clamping leaves positions inside the cable radius unchanged', () => {
  assert.deepEqual(clampToRadius(2, -1), { x: 2, y: -1 });
});

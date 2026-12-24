import test from 'node:test';
import assert from 'node:assert/strict';
import {
  PLAYER_POV,
  ENVELOPE_SCALE,
  ENVELOPE_BASE_HALF_SIZE,
  ENVELOPE_HALF_SIZE,
  CORE_HIT_RADIUS,
  playerAabb,
  packetAabb,
  aabbIntersects,
  rotatedBoxIntersectsAabb,
  sphereIntersectsAabb,
  clampToRadius,
  obbIntersectsObb,
  obbIntersectsAabb,
  sphereIntersectsObb,
  obbRadiusInDirection,
  sweptObbIntersectsObb
} from '../collision.mjs';

test('player POV box is centred at the camera station on the cable path', () => {
  const box = playerAabb({ x: 1.25, y: -0.5, z: 20 });
  assert.deepEqual(box.center, { x: 1.25, y: -0.5, z: 21.7 });
  assert.deepEqual(box.halfSize, { x: PLAYER_POV.halfWidth, y: PLAYER_POV.halfHeight, z: PLAYER_POV.halfDepth });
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
  const player = { center: { x: 0.6, y: 0.6, z: 0 }, halfSize: { x: 0.05, y: 0.05, z: 0.2 } };
  const packet = { x: 0, y: 0, z: 0, w: 2, h: 0.2, d: 0.4, rotationZ: Math.PI / 4 };
  assert.equal(rotatedBoxIntersectsAabb(player, packet), true);
});

test('rotated packet hitbox rejects a false collision in its broadphase corner', () => {
  const player = { center: { x: 0.7, y: -0.7, z: 0 }, halfSize: { x: 0.05, y: 0.05, z: 0.2 } };
  const packet = { x: 0, y: 0, z: 0, w: 2, h: 0.2, d: 0.4, rotationZ: Math.PI / 4 };
  assert.equal(rotatedBoxIntersectsAabb(player, packet), false);
});

test('rotated packet hitbox rejects collisions outside packet depth', () => {
  const player = { center: { x: 0, y: 0, z: 1 }, halfSize: { x: 0.5, y: 0.5, z: 0.2 } };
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

const identityAxes = [
  { x: 1, y: 0, z: 0 },
  { x: 0, y: 1, z: 0 },
  { x: 0, y: 0, z: 1 }
];

test('envelope visual and collider dimensions are reduced by exactly 10%', () => {
  assert.equal(ENVELOPE_SCALE, 0.9);
  assert.deepEqual(ENVELOPE_BASE_HALF_SIZE, { x: 1.2, y: 0.74, z: 0.22 });
  assert.deepEqual(ENVELOPE_HALF_SIZE, { x: 1.08, y: 0.666, z: 0.198 });
  assert.ok(Math.abs(ENVELOPE_HALF_SIZE.x / ENVELOPE_BASE_HALF_SIZE.x - 0.9) < 1e-12);
  assert.ok(Math.abs(ENVELOPE_HALF_SIZE.y / ENVELOPE_BASE_HALF_SIZE.y - 0.9) < 1e-12);
  assert.ok(Math.abs(ENVELOPE_HALF_SIZE.z / ENVELOPE_BASE_HALF_SIZE.z - 0.9) < 1e-12);
});

test('oriented envelope collider detects contact with an obstacle', () => {
  const envelope = { center: { x: 0, y: 0, z: 0 }, halfSize: ENVELOPE_HALF_SIZE, axes: identityAxes };
  const obstacle = { center: { x: 1.8, y: 0, z: 0 }, halfSize: { x: 0.8, y: 0.5, z: 0.3 }, axes: identityAxes };
  assert.equal(obbIntersectsObb(envelope, obstacle), true);
});

test('oriented envelope collider rejects a separated obstacle', () => {
  const envelope = { center: { x: 0, y: 0, z: 0 }, halfSize: ENVELOPE_HALF_SIZE, axes: identityAxes };
  const obstacle = { center: { x: 0, y: 0, z: 0.8 }, halfSize: { x: 0.5, y: 0.5, z: 0.3 }, axes: identityAxes };
  assert.equal(obbIntersectsObb(envelope, obstacle), false);
});

test('rotated envelope collider uses its actual orientation against an AABB', () => {
  const angle = Math.PI / 2;
  const rotated = {
    center: { x: 0, y: 0, z: 0 },
    halfSize: ENVELOPE_HALF_SIZE,
    axes: [
      { x: Math.cos(angle), y: Math.sin(angle), z: 0 },
      { x: -Math.sin(angle), y: Math.cos(angle), z: 0 },
      { x: 0, y: 0, z: 1 }
    ]
  };
  assert.equal(obbIntersectsAabb(rotated, { center: { x: 0, y: 1.3, z: 0 }, halfSize: { x: 0.3, y: 0.3, z: 0.3 } }), true);
});

test('core sphere collects against the oriented envelope box', () => {
  const envelope = { center: { x: 0, y: 0, z: 0 }, halfSize: ENVELOPE_HALF_SIZE, axes: identityAxes };
  assert.equal(sphereIntersectsObb({ x: 1.5, y: 0, z: 0 }, 0.45, envelope), true);
  assert.equal(sphereIntersectsObb({ x: 2.0, y: 0, z: 0 }, 0.45, envelope), false);
});

test('wall clearance uses the oriented envelope projection', () => {
  const envelope = { center: { x: 0, y: 0, z: 0 }, halfSize: ENVELOPE_HALF_SIZE, axes: identityAxes };
  assert.equal(obbRadiusInDirection(envelope, { x: 1, y: 0, z: 0 }), ENVELOPE_HALF_SIZE.x);
  assert.equal(obbRadiusInDirection(envelope, { x: 0, y: 1, z: 0 }), ENVELOPE_HALF_SIZE.y);
});

const sweepBox = (z, x = 0) => ({
  center: { x, y: 0, z },
  halfSize: { x: 0.12, y: 0.12, z: 0.12 },
  axes: identityAxes
});

test('swept OBB detects a thin obstacle crossed between two clear frame positions', () => {
  const start = sweepBox(-2);
  const end = sweepBox(2);
  const obstacle = sweepBox(0);
  assert.equal(obbIntersectsObb(start, obstacle), false);
  assert.equal(obbIntersectsObb(end, obstacle), false);
  assert.equal(sweptObbIntersectsObb(start, end, obstacle), true);
});

test('swept OBB rejects a path that passes beside an obstacle', () => {
  const start = sweepBox(-2);
  const end = sweepBox(2);
  const obstacle = sweepBox(0, 1.5);
  assert.equal(sweptObbIntersectsObb(start, end, obstacle), false);
});

test('swept OBB includes endpoint contact and validates its sample spacing', () => {
  const start = sweepBox(-1);
  const end = sweepBox(0);
  const obstacle = sweepBox(0);
  assert.equal(sweptObbIntersectsObb(start, end, obstacle), true);
  assert.throws(() => sweptObbIntersectsObb(start, end, obstacle, 0), RangeError);
  assert.throws(() => sweptObbIntersectsObb(start, end, obstacle, Number.NaN), RangeError);
});

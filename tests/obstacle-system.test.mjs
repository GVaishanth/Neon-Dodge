import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createObstacleSystem,
  registerObstacle,
  tickObstacleSystem,
  resolveObstacle,
  getNearestObstacleAhead,
  pruneObstacleSystem,
  clearObstacleSystem
} from '../obstacle-system.mjs';

const obstacle = (z, extra = {}) => ({ x: 0, y: 0, z, ...extra });

test('new obstacle system starts empty and assigns stable IDs and types', () => {
  const system = createObstacleSystem();
  assert.deepEqual(system.active, []);
  const packet = registerObstacle(system, obstacle(30), 'packet');
  const gate = registerObstacle(system, obstacle(45), 'gate');
  assert.equal(packet.id, 1);
  assert.equal(gate.id, 2);
  assert.equal(packet.type, 'packet');
  assert.equal(gate.type, 'gate');
});

test('registration rejects invalid capacity, position and obstacle type', () => {
  assert.throws(() => createObstacleSystem({ maxActive: 0 }), RangeError);
  const system = createObstacleSystem();
  assert.throws(() => registerObstacle(system, obstacle(Number.NaN)), RangeError);
  assert.throws(() => registerObstacle(system, obstacle(2), ''), TypeError);
  const limited = createObstacleSystem({ maxActive: 1 });
  registerObstacle(limited, obstacle(1));
  assert.throws(() => registerObstacle(limited, obstacle(2)), RangeError);
});

test('capacity becomes available after a resolved obstacle is pruned', () => {
  const system = createObstacleSystem({ maxActive: 1 });
  const first = registerObstacle(system, obstacle(10));
  assert.equal(resolveObstacle(system, first.id, 'passed'), true);
  assert.equal(pruneObstacleSystem(system).length, 1);
  assert.equal(registerObstacle(system, obstacle(20)).id, 2);
});

test('lifecycle ticking advances active age and invokes the obstacle updater', () => {
  const system = createObstacleSystem();
  const item = registerObstacle(system, obstacle(10, { angle: 0 }));
  tickObstacleSystem(system, 0.5, (entry, dt) => { entry.angle += dt * 2; });
  assert.equal(item.age, 0.5);
  assert.equal(item.angle, 1);
  tickObstacleSystem(system, Number.NaN);
  assert.equal(item.age, 0.5);
});

test('resolved obstacles stop updating and cannot be resolved twice', () => {
  const system = createObstacleSystem();
  const item = registerObstacle(system, obstacle(10));
  assert.equal(resolveObstacle(system, item.id, 'collided'), true);
  assert.equal(resolveObstacle(system, item.id, 'passed'), false);
  tickObstacleSystem(system, 1);
  assert.equal(item.age, 0);
  assert.equal(item.resolution, 'collided');
});

test('warning query selects the nearest active obstacle ahead within range', () => {
  const system = createObstacleSystem();
  const far = registerObstacle(system, obstacle(80), 'turbine');
  const near = registerObstacle(system, obstacle(35), 'gate');
  const laser = registerObstacle(system, obstacle(20), 'laser');
  resolveObstacle(system, laser.id, 'collided');
  assert.equal(getNearestObstacleAhead(system, 10, 60), near);
  assert.equal(getNearestObstacleAhead(system, 10, 9), null);
  assert.equal(getNearestObstacleAhead(system, 40, 100), far);
});

test('warning query ignores obstacles behind the player and resolved obstacles', () => {
  const system = createObstacleSystem();
  registerObstacle(system, obstacle(5));
  const ahead = registerObstacle(system, obstacle(25));
  resolveObstacle(system, ahead.id, 'collected');
  assert.equal(getNearestObstacleAhead(system, 10), null);
});

test('pruning removes resolved and expired obstacles without replacing active array', () => {
  const system = createObstacleSystem();
  const originalArray = system.active;
  const resolved = registerObstacle(system, obstacle(12));
  registerObstacle(system, obstacle(4));
  const retained = registerObstacle(system, obstacle(30));
  resolveObstacle(system, resolved.id, 'collided');
  const removed = pruneObstacleSystem(system, item => item.z < 10);
  assert.deepEqual(removed.map(item => item.id).sort(), [resolved.id, 2].sort());
  assert.equal(system.active, originalArray);
  assert.deepEqual(system.active, [retained]);
});

test('clear empties active obstacles and preserves ID sequence', () => {
  const system = createObstacleSystem();
  registerObstacle(system, obstacle(12));
  assert.equal(clearObstacleSystem(system).length, 1);
  assert.equal(system.active.length, 0);
  assert.equal(registerObstacle(system, obstacle(20)).id, 2);
});

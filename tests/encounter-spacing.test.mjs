import test from 'node:test';
import assert from 'node:assert/strict';
import { createObstacleSystem, registerObstacle, resolveObstacle } from '../obstacle-system.mjs';
import { ENCOUNTER_MIN_SPACING, canSpawnEncounter } from '../encounter-spacing.mjs';

const makeSystem = () => createObstacleSystem();
const add = (system, z, type) => registerObstacle(system, { x: 0, y: 0, z }, type);

test('all set-piece families have explicit, progressively stricter spacing', () => {
  assert.deepEqual(ENCOUNTER_MIN_SPACING, {
    'rotating-gate': 26,
    'laser-barrier': 30,
    'rotating-turbine': 34,
    'closing-wall': 38
  });
});

test('encounter spacing is symmetric and uses the stricter family requirement', () => {
  const gateFirst = makeSystem();
  add(gateFirst, 100, 'rotating-gate');
  const wallCheck = canSpawnEncounter(gateFirst, 137, 'closing-wall');
  assert.equal(wallCheck.allowed, true);
  assert.equal(wallCheck.requiredSpacing, 38);

  const wallFirst = makeSystem();
  add(wallFirst, 100, 'closing-wall');
  const gateCheck = canSpawnEncounter(wallFirst, 137, 'rotating-gate');
  assert.equal(gateCheck.allowed, true);
  assert.equal(gateCheck.requiredSpacing, 38);

  assert.equal(canSpawnEncounter(gateFirst, 138, 'closing-wall').allowed, true);
  assert.equal(canSpawnEncounter(gateFirst, 137.999, 'closing-wall').allowed, false);
});

test('mixed encounter checks report the nearest blocking active hazard', () => {
  const system = makeSystem();
  add(system, 60, 'rotating-gate');
  const nearest = add(system, 91, 'laser-barrier');
  add(system, 130, 'closing-wall');
  const result = canSpawnEncounter(system, 115, 'rotating-gate');
  assert.equal(result.allowed, false);
  assert.equal(result.blockingObstacle, nearest);
  assert.equal(result.distance, 24);
  assert.equal(result.requiredSpacing, 30);
});

test('resolved encounters no longer block later encounters', () => {
  const system = makeSystem();
  const old = add(system, 100, 'closing-wall');
  resolveObstacle(system, old.id, 'cleared');
  const result = canSpawnEncounter(system, 110, 'rotating-gate');
  assert.equal(result.allowed, true);
  assert.equal(result.blockingObstacle, null);
  assert.equal(result.distance, Infinity);
});

test('spacing boundary is inclusive and distant encounters remain eligible', () => {
  const system = makeSystem();
  add(system, 100, 'rotating-turbine');
  assert.equal(canSpawnEncounter(system, 134, 'laser-barrier').allowed, true);
  assert.equal(canSpawnEncounter(system, 133.999, 'laser-barrier').allowed, false);
  assert.equal(canSpawnEncounter(system, 180, 'closing-wall').allowed, true);
});

test('invalid systems, positions and encounter types are rejected', () => {
  assert.throws(() => canSpawnEncounter(null, 10, 'rotating-gate'), TypeError);
  assert.throws(() => canSpawnEncounter(makeSystem(), Number.NaN, 'rotating-gate'), RangeError);
  assert.throws(() => canSpawnEncounter(makeSystem(), 10, 'unknown'), RangeError);
});

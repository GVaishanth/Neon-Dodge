import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SECTOR_LENGTH,
  SECTOR_TRANSITION_DISTANCE,
  SECTORS,
  getSectorState
} from '../sectors.mjs';

test('defines five ordered sectors across the 6 km link', () => {
  assert.equal(SECTORS.length, 5);
  assert.deepEqual(SECTORS.map(sector => sector.startDistance), [0, 1200, 2400, 3600, 4800]);
  assert.equal(SECTOR_LENGTH * SECTORS.length, 6000);
});

test('selects the expected sector at each distance boundary', () => {
  for (let index = 0; index < SECTORS.length; index += 1) {
    const state = getSectorState(index * SECTOR_LENGTH);
    assert.equal(state.sectorIndex, index);
    assert.equal(state.sector.id, SECTORS[index].id);
  }
});

test('cross-fades from the previous palette into each new sector', () => {
  for (let index = 1; index < SECTORS.length; index += 1) {
    const boundary = index * SECTOR_LENGTH;
    const atBoundary = getSectorState(boundary);
    const halfway = getSectorState(boundary + SECTOR_TRANSITION_DISTANCE / 2);
    const complete = getSectorState(boundary + SECTOR_TRANSITION_DISTANCE);
    assert.equal(atBoundary.transitionProgress, 0);
    assert.ok(halfway.transitionProgress > 0 && halfway.transitionProgress < 1);
    assert.equal(complete.transitionProgress, 1);
    assert.deepEqual(complete.colors, SECTORS[index].colors);
  }
});

test('keeps palette colours continuous at sector boundaries', () => {
  for (let index = 1; index < SECTORS.length; index += 1) {
    const boundary = index * SECTOR_LENGTH;
    const before = getSectorState(boundary - 0.001);
    const at = getSectorState(boundary);
    assert.deepEqual(at.colors, before.colors);
    assert.equal(at.colors.traces.length, 8);
  }
});

test('reports within-sector progress and clamps at the destination', () => {
  assert.equal(getSectorState(600).sectorProgress, 0.5);
  assert.equal(getSectorState(6000).sectorIndex, 4);
  assert.equal(getSectorState(9000).distance, 6000);
  assert.equal(getSectorState(9000).sectorProgress, 1);
});

test('rejects negative and non-finite distances', () => {
  for (const distance of [-1, NaN, Infinity, -Infinity]) {
    assert.throws(() => getSectorState(distance), RangeError);
  }
});

test('sector palette transitions remain finite and bounded throughout the route', () => {
  for (let distance = 0; distance <= 6000; distance += 5) {
    const state = getSectorState(distance);
    assert.ok(state.transitionProgress >= 0 && state.transitionProgress <= 1);
    assert.ok(state.sectorProgress >= 0 && state.sectorProgress <= 1);
    for (const color of Object.values(state.colors).flat()) {
      assert.ok(Number.isInteger(color));
      assert.ok(color >= 0 && color <= 0xffffff);
    }
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { ENVELOPE_HALF_SIZE, obbIntersectsObb } from '../collision.mjs';
import { CLOSING_WALL_DIMENSIONS, getClosingWallState, createClosingWallCollisionBoxes } from '../closing-wall.mjs';

function envelopeBox({ x = 0, y = 0, z = 0, roll = 0 } = {}) {
  const cosine = Math.cos(roll);
  const sine = Math.sin(roll);
  return {
    center: { x, y, z },
    halfSize: ENVELOPE_HALF_SIZE,
    axes: [
      { x: cosine, y: sine, z: 0 },
      { x: -sine, y: cosine, z: 0 },
      { x: 0, y: 0, z: 1 }
    ]
  };
}

test('closing wall starts with a warning and a fully open central passage', () => {
  const state = getClosingWallState(0, 0);
  assert.equal(state.status, 'warning');
  assert.equal(state.openHeight, CLOSING_WALL_DIMENSIONS.maxOpeningHeight);
  assert.equal(state.timeToToggle, CLOSING_WALL_DIMENSIONS.warningDuration);
});

test('closing, hold, and reopening phases follow the configured cycle', () => {
  const warning = CLOSING_WALL_DIMENSIONS.warningDuration;
  const closing = CLOSING_WALL_DIMENSIONS.closingDuration;
  const closed = CLOSING_WALL_DIMENSIONS.closedDuration;
  const stateClosing = getClosingWallState(warning + closing / 2);
  const stateClosed = getClosingWallState(warning + closing + 1e-6);
  const stateOpening = getClosingWallState(warning + closing + closed + CLOSING_WALL_DIMENSIONS.openingDuration / 2 + 1e-6);
  assert.equal(stateClosing.status, 'closing');
  assert.ok(stateClosing.openHeight < CLOSING_WALL_DIMENSIONS.maxOpeningHeight);
  assert.ok(stateClosing.openHeight > CLOSING_WALL_DIMENSIONS.minOpeningHeight);
  assert.equal(stateClosed.status, 'closed');
  assert.equal(stateClosed.openHeight, CLOSING_WALL_DIMENSIONS.minOpeningHeight);
  assert.equal(stateOpening.status, 'opening');
  assert.ok(stateOpening.openHeight > CLOSING_WALL_DIMENSIONS.minOpeningHeight);
});

test('phase offset produces deterministic repeatable shutter timing', () => {
  assert.deepEqual(getClosingWallState(1.25, 2.4), getClosingWallState(1.25, 2.4));
  assert.equal(getClosingWallState(0, CLOSING_WALL_DIMENSIONS.cycleDuration).status, 'warning');
});

test('the minimum central opening remains clear for a centered, level envelope', () => {
  const state = { openHeight: CLOSING_WALL_DIMENSIONS.minOpeningHeight };
  const panels = createClosingWallCollisionBoxes({}, state);
  assert.equal(panels.length, 2);
  assert.equal(panels.some(panel => obbIntersectsObb(envelopeBox(), panel)), false);
});

test('the upper and lower collision panels close symmetrically around the centerline', () => {
  const [top, bottom] = createClosingWallCollisionBoxes({ x: 0.4, y: -0.2, z: 12 }, { openHeight: 3.4 });
  assert.equal(top.center.x, 0.4);
  assert.equal(bottom.center.x, 0.4);
  assert.equal(top.center.z, 12);
  assert.equal(bottom.center.z, 12);
  assert.ok(Math.abs(top.center.y + bottom.center.y + 0.4) < 1e-9);
  assert.equal(top.halfSize.x, CLOSING_WALL_DIMENSIONS.width / 2);
});

test('a shutter collision is detected near the closing edge', () => {
  const state = { openHeight: CLOSING_WALL_DIMENSIONS.minOpeningHeight };
  const [top] = createClosingWallCollisionBoxes({}, state);
  assert.equal(obbIntersectsObb(envelopeBox({ y: top.center.y }), top), true);
  assert.equal(obbIntersectsObb(envelopeBox(), top), false);
});

test('invalid timing, transforms, and opening dimensions are rejected', () => {
  assert.throws(() => getClosingWallState(-1), RangeError);
  assert.throws(() => getClosingWallState(0, 0, { ...CLOSING_WALL_DIMENSIONS, cycleDuration: 8 }), RangeError);
  assert.throws(() => createClosingWallCollisionBoxes({}, { openHeight: 0 }), RangeError);
  assert.throws(() => createClosingWallCollisionBoxes({ x: Number.NaN }), RangeError);
});

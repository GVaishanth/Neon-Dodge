import test from 'node:test';
import assert from 'node:assert/strict';
import { ENVELOPE_HALF_SIZE, obbIntersectsObb } from '../collision.mjs';
import { ROTATING_GATE_DIMENSIONS, createRotatingGateCollisionBoxes, fitsRotatingGateOpening } from '../rotating-gate.mjs';

function envelopeBox(roll = 0, x = 0, y = 0, z = 0) {
  const cosine = Math.cos(roll), sine = Math.sin(roll);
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

test('gate frame defines a positive opening inside the outer rails', () => {
  assert.ok(ROTATING_GATE_DIMENSIONS.outerWidth > ROTATING_GATE_DIMENSIONS.openingWidth);
  assert.ok(ROTATING_GATE_DIMENSIONS.outerHeight > ROTATING_GATE_DIMENSIONS.openingHeight);
  assert.equal(createRotatingGateCollisionBoxes().length, 4);
});

test('aligned envelope fits through an aligned gate', () => {
  assert.equal(fitsRotatingGateOpening({ halfWidth: ENVELOPE_HALF_SIZE.x, halfHeight: ENVELOPE_HALF_SIZE.y, roll: 0, gateAngle: 0 }), true);
});

test('Q/E roll alignment is required when the gate rotates', () => {
  const base = { halfWidth: ENVELOPE_HALF_SIZE.x, halfHeight: ENVELOPE_HALF_SIZE.y, gateAngle: 0.48 };
  assert.equal(fitsRotatingGateOpening({ ...base, roll: 0 }), false);
  assert.equal(fitsRotatingGateOpening({ ...base, roll: 0.48 }), true);
});

test('oriented gate rails reject aligned passage and detect a misaligned strike', () => {
  assert.equal(createRotatingGateCollisionBoxes({ angle: 0 }).some(bar => obbIntersectsObb(envelopeBox(0), bar)), false);
  const rotated = createRotatingGateCollisionBoxes({ angle: 0.48 });
  assert.equal(rotated.some(bar => obbIntersectsObb(envelopeBox(0), bar)), true);
  assert.equal(rotated.some(bar => obbIntersectsObb(envelopeBox(0.48), bar)), false);
});

test('gate rail centers and axes rotate together around the cable axis', () => {
  const [top] = createRotatingGateCollisionBoxes({ x: 1, y: 2, z: 3, angle: Math.PI / 2 });
  const railOffset = ROTATING_GATE_DIMENSIONS.openingHeight / 2 + (ROTATING_GATE_DIMENSIONS.outerHeight - ROTATING_GATE_DIMENSIONS.openingHeight) / 4;
  assert.ok(Math.abs(top.center.x - (1 - railOffset)) < 1e-9);
  assert.ok(Math.abs(top.center.y - 2) < 1e-9);
  assert.ok(Math.abs(top.axes[0].x) < 1e-9);
  assert.ok(Math.abs(top.axes[0].y - 1) < 1e-9);
});

test('invalid gate transforms and envelope footprints are rejected', () => {
  assert.throws(() => createRotatingGateCollisionBoxes({ angle: Number.NaN }), RangeError);
  assert.throws(() => fitsRotatingGateOpening({ halfWidth: -1, halfHeight: 1, roll: 0, gateAngle: 0 }), RangeError);
});

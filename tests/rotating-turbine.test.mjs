import test from 'node:test';
import assert from 'node:assert/strict';
import { ENVELOPE_HALF_SIZE, obbIntersectsObb } from '../collision.mjs';
import { ROTATING_TURBINE_DIMENSIONS, createRotatingTurbineCollisionBoxes } from '../rotating-turbine.mjs';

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

test('turbine dimensions describe a three-blade rotor and central hub', () => {
  assert.equal(ROTATING_TURBINE_DIMENSIONS.bladeCount, 3);
  assert.ok(ROTATING_TURBINE_DIMENSIONS.bladeLength > ROTATING_TURBINE_DIMENSIONS.hubRadius);
  assert.equal(createRotatingTurbineCollisionBoxes().length, 4);
});

test('the hub and radial blades collide at their visible centers', () => {
  const [hub, firstBlade] = createRotatingTurbineCollisionBoxes();
  assert.equal(obbIntersectsObb(envelopeBox(), hub), true);
  assert.equal(obbIntersectsObb(envelopeBox({ x: ROTATING_TURBINE_DIMENSIONS.hubRadius + ROTATING_TURBINE_DIMENSIONS.bladeLength / 2 }), firstBlade), true);
});

test('blade centers and local axes rotate together around the hub', () => {
  const quarterTurn = createRotatingTurbineCollisionBoxes({ x: 1, y: 2, z: 3, angle: Math.PI / 2 });
  const firstBlade = quarterTurn[1];
  const centerRadius = ROTATING_TURBINE_DIMENSIONS.hubRadius + ROTATING_TURBINE_DIMENSIONS.bladeLength / 2;
  assert.ok(Math.abs(firstBlade.center.x - 1) < 1e-9);
  assert.ok(Math.abs(firstBlade.center.y - (2 + centerRadius)) < 1e-9);
  assert.ok(Math.abs(firstBlade.axes[0].x) < 1e-9);
  assert.ok(Math.abs(firstBlade.axes[0].y - 1) < 1e-9);
});

test('the three blades remain evenly spaced at 120-degree intervals', () => {
  const boxes = createRotatingTurbineCollisionBoxes({ angle: 0.37 });
  const angles = boxes.slice(1).map(box => Math.atan2(box.axes[0].y, box.axes[0].x));
  for (let index = 1; index < angles.length; index += 1) {
    const spacing = (angles[index] - angles[index - 1] + Math.PI * 2) % (Math.PI * 2);
    assert.ok(Math.abs(spacing - Math.PI * 2 / 3) < 1e-9);
  }
});

test('rotor angle changes the collision corridor rather than leaving static hitboxes', () => {
  const aligned = createRotatingTurbineCollisionBoxes({ angle: 0 });
  const rotated = createRotatingTurbineCollisionBoxes({ angle: Math.PI / 6 });
  const craft = envelopeBox({ x: 0, y: 1.8, roll: Math.PI / 2 });
  assert.notEqual(
    aligned.some(blade => obbIntersectsObb(craft, blade)),
    rotated.some(blade => obbIntersectsObb(craft, blade))
  );
});

test('invalid transforms and dimensions are rejected', () => {
  assert.throws(() => createRotatingTurbineCollisionBoxes({ angle: Number.NaN }), RangeError);
  assert.throws(() => createRotatingTurbineCollisionBoxes({}, { ...ROTATING_TURBINE_DIMENSIONS, bladeCount: 1 }), RangeError);
  assert.throws(() => createRotatingTurbineCollisionBoxes({}, { ...ROTATING_TURBINE_DIMENSIONS, depth: 0 }), RangeError);
});

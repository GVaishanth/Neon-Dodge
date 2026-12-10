export const ROTATING_GATE_DIMENSIONS = Object.freeze({
  outerWidth: 4.8,
  outerHeight: 4.2,
  openingWidth: 2.85,
  openingHeight: 2.0,
  depth: 0.5
});

const rotate = (x, y, angle) => ({
  x: x * Math.cos(angle) - y * Math.sin(angle),
  y: x * Math.sin(angle) + y * Math.cos(angle)
});

/** Four oriented boxes matching the visible top, bottom, left and right rails. */
export function createRotatingGateCollisionBoxes({ x = 0, y = 0, z = 0, angle = 0 } = {}, dimensions = ROTATING_GATE_DIMENSIONS) {
  const values = [x, y, z, angle, dimensions.outerWidth, dimensions.outerHeight, dimensions.openingWidth, dimensions.openingHeight, dimensions.depth];
  if (!values.every(Number.isFinite) || dimensions.outerWidth <= dimensions.openingWidth ||
      dimensions.outerHeight <= dimensions.openingHeight || dimensions.openingWidth <= 0 ||
      dimensions.openingHeight <= 0 || dimensions.depth <= 0) {
    throw new RangeError('Rotating gate dimensions and transform must be valid');
  }
  const sideWidth = (dimensions.outerWidth - dimensions.openingWidth) / 2;
  const railHeight = (dimensions.outerHeight - dimensions.openingHeight) / 2;
  const bars = [
    { x: 0, y: dimensions.openingHeight / 2 + railHeight / 2, halfWidth: dimensions.outerWidth / 2, halfHeight: railHeight / 2 },
    { x: 0, y: -dimensions.openingHeight / 2 - railHeight / 2, halfWidth: dimensions.outerWidth / 2, halfHeight: railHeight / 2 },
    { x: dimensions.openingWidth / 2 + sideWidth / 2, y: 0, halfWidth: sideWidth / 2, halfHeight: dimensions.openingHeight / 2 },
    { x: -dimensions.openingWidth / 2 - sideWidth / 2, y: 0, halfWidth: sideWidth / 2, halfHeight: dimensions.openingHeight / 2 }
  ];
  return bars.map(bar => {
    const offset = rotate(bar.x, bar.y, angle);
    return {
      center: { x: x + offset.x, y: y + offset.y, z },
      halfSize: { x: bar.halfWidth, y: bar.halfHeight, z: dimensions.depth / 2 },
      axes: [
        { x: Math.cos(angle), y: Math.sin(angle), z: 0 },
        { x: -Math.sin(angle), y: Math.cos(angle), z: 0 },
        { x: 0, y: 0, z: 1 }
      ]
    };
  });
}

/** Check the envelope face against the rotating gate's rectangular aperture. */
export function fitsRotatingGateOpening({ halfWidth, halfHeight, roll, gateAngle, clearance = 0.08 }, dimensions = ROTATING_GATE_DIMENSIONS) {
  const values = [halfWidth, halfHeight, roll, gateAngle, clearance];
  if (!values.every(Number.isFinite) || halfWidth <= 0 || halfHeight <= 0 || clearance < 0) {
    throw new RangeError('Envelope footprint and clearance must be valid');
  }
  const relativeRoll = roll - gateAngle;
  const cosine = Math.abs(Math.cos(relativeRoll));
  const sine = Math.abs(Math.sin(relativeRoll));
  const projectedWidth = halfWidth * cosine + halfHeight * sine;
  const projectedHeight = halfWidth * sine + halfHeight * cosine;
  return projectedWidth + clearance <= dimensions.openingWidth / 2 &&
    projectedHeight + clearance <= dimensions.openingHeight / 2;
}

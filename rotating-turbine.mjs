export const ROTATING_TURBINE_DIMENSIONS = Object.freeze({
  bladeLength: 1.62,
  bladeWidth: 0.42,
  hubRadius: 0.42,
  depth: 0.44,
  bladeCount: 3
});

const TAU = Math.PI * 2;

/**
 * Return oriented boxes for the hub and three radial blades.
 * Blade geometry starts at the hub perimeter and extends outwards;
 * every box uses the same angle as the rendered rotor.
 */
export function createRotatingTurbineCollisionBoxes(
  { x = 0, y = 0, z = 0, angle = 0 } = {},
  dimensions = ROTATING_TURBINE_DIMENSIONS
) {
  const values = [
    x, y, z, angle,
    dimensions.bladeLength, dimensions.bladeWidth,
    dimensions.hubRadius, dimensions.depth, dimensions.bladeCount
  ];
  if (!values.every(Number.isFinite) ||
      dimensions.bladeLength <= 0 || dimensions.bladeWidth <= 0 ||
      dimensions.hubRadius <= 0 || dimensions.depth <= 0 ||
      !Number.isInteger(dimensions.bladeCount) || dimensions.bladeCount < 2) {
    throw new RangeError('Turbine transform and dimensions must be valid');
  }

  const halfDepth = dimensions.depth / 2;
  const hub = {
    center: { x, y, z },
    halfSize: { x: dimensions.hubRadius, y: dimensions.hubRadius, z: halfDepth },
    axes: [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 }
    ]
  };
  const bladeCenter = dimensions.hubRadius + dimensions.bladeLength / 2;
  const blades = Array.from({ length: dimensions.bladeCount }, (_, index) => {
    const bladeAngle = angle + index * TAU / dimensions.bladeCount;
    const cosine = Math.cos(bladeAngle);
    const sine = Math.sin(bladeAngle);
    return {
      center: {
        x: x + cosine * bladeCenter,
        y: y + sine * bladeCenter,
        z
      },
      halfSize: {
        x: dimensions.bladeLength / 2,
        y: dimensions.bladeWidth / 2,
        z: halfDepth
      },
      axes: [
        { x: cosine, y: sine, z: 0 },
        { x: -sine, y: cosine, z: 0 },
        { x: 0, y: 0, z: 1 }
      ]
    };
  });
  return [hub, ...blades];
}

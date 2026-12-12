export const CLOSING_WALL_DIMENSIONS = Object.freeze({
  width: 10.6,
  panelHeight: 3.0,
  depth: 0.56,
  maxOpeningHeight: 7.4,
  minOpeningHeight: 2.65,
  warningDuration: 1.4,
  closingDuration: 2.2,
  closedDuration: 1.2,
  openingDuration: 2.2,
  cycleDuration: 7.0
});

const positiveModulo = (value, divisor) => ((value % divisor) + divisor) % divisor;

export function getClosingWallState(age, phaseOffset = 0, dimensions = CLOSING_WALL_DIMENSIONS) {
  const values = [
    age, phaseOffset, dimensions.width, dimensions.panelHeight, dimensions.depth,
    dimensions.maxOpeningHeight, dimensions.minOpeningHeight,
    dimensions.warningDuration, dimensions.closingDuration,
    dimensions.closedDuration, dimensions.openingDuration, dimensions.cycleDuration
  ];
  const segmentTotal = dimensions.warningDuration + dimensions.closingDuration +
    dimensions.closedDuration + dimensions.openingDuration;
  if (!values.every(Number.isFinite) || age < 0 || dimensions.width <= 0 ||
      dimensions.panelHeight <= 0 || dimensions.depth <= 0 ||
      dimensions.maxOpeningHeight <= dimensions.minOpeningHeight ||
      dimensions.minOpeningHeight <= 0 || dimensions.warningDuration <= 0 ||
      dimensions.closingDuration <= 0 || dimensions.closedDuration <= 0 ||
      dimensions.openingDuration <= 0 || dimensions.cycleDuration <= 0 ||
      Math.abs(segmentTotal - dimensions.cycleDuration) > 1e-9) {
    throw new RangeError('Closing wall timing and dimensions must be valid');
  }

  const phase = positiveModulo(age + phaseOffset, dimensions.cycleDuration);
  const closeStart = dimensions.warningDuration;
  const closedStart = closeStart + dimensions.closingDuration;
  const openStart = closedStart + dimensions.closedDuration;
  const openingEnd = openStart + dimensions.openingDuration;
  const span = dimensions.maxOpeningHeight - dimensions.minOpeningHeight;

  if (phase < closeStart) {
    return {
      phase, status: 'warning', openHeight: dimensions.maxOpeningHeight,
      timeToToggle: closeStart - phase
    };
  }
  if (phase < closedStart) {
    const progress = (phase - closeStart) / dimensions.closingDuration;
    return {
      phase, status: 'closing',
      openHeight: dimensions.maxOpeningHeight - span * progress,
      timeToToggle: closedStart - phase
    };
  }
  if (phase < openStart) {
    return {
      phase, status: 'closed', openHeight: dimensions.minOpeningHeight,
      timeToToggle: openStart - phase
    };
  }
  const progress = (phase - openStart) / dimensions.openingDuration;
  return {
    phase: phase < openingEnd ? phase : 0,
    status: 'opening',
    openHeight: dimensions.minOpeningHeight + span * progress,
    timeToToggle: openingEnd - phase
  };
}

/** Two axis-aligned panel volumes matching the upper and lower moving shutters. */
export function createClosingWallCollisionBoxes(
  { x = 0, y = 0, z = 0 } = {},
  state = { openHeight: CLOSING_WALL_DIMENSIONS.maxOpeningHeight },
  dimensions = CLOSING_WALL_DIMENSIONS
) {
  const values = [x, y, z, state.openHeight, dimensions.width, dimensions.panelHeight, dimensions.depth];
  if (!values.every(Number.isFinite) || state.openHeight < dimensions.minOpeningHeight ||
      state.openHeight > dimensions.maxOpeningHeight ||
      dimensions.width <= 0 || dimensions.panelHeight <= 0 || dimensions.depth <= 0) {
    throw new RangeError('Closing wall transform and opening must be valid');
  }
  const offset = state.openHeight / 2 + dimensions.panelHeight / 2;
  const makePanel = sign => ({
    center: { x, y: y + sign * offset, z },
    halfSize: { x: dimensions.width / 2, y: dimensions.panelHeight / 2, z: dimensions.depth / 2 },
    axes: [
      { x: 1, y: 0, z: 0 },
      { x: 0, y: 1, z: 0 },
      { x: 0, y: 0, z: 1 }
    ]
  });
  return [makePanel(1), makePanel(-1)];
}

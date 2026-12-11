export const LASER_BARRIER_DIMENSIONS = Object.freeze({ width: 4.8, thickness: 0.14, depth: 0.16, period: 6.2, activeDuration: 4.2, verticalAmplitude: 0.48, verticalFrequency: 0.82 });
const positiveModulo = (value, divisor) => ((value % divisor) + divisor) % divisor;
export function getLaserBarrierState(age, phaseOffset = 0, dimensions = LASER_BARRIER_DIMENSIONS) {
  const values = [age, phaseOffset, dimensions.period, dimensions.activeDuration, dimensions.verticalAmplitude, dimensions.verticalFrequency];
  if (!values.every(Number.isFinite) || age < 0 || dimensions.period <= 0 || dimensions.activeDuration <= 0 || dimensions.activeDuration >= dimensions.period || dimensions.verticalAmplitude < 0 || dimensions.verticalFrequency < 0) throw new RangeError('Laser timing and motion parameters must be valid');
  const elapsed = age + phaseOffset, phase = positiveModulo(elapsed, dimensions.period);
  return { phase, active: phase < dimensions.activeDuration, beamY: Math.sin(elapsed * dimensions.verticalFrequency) * dimensions.verticalAmplitude, timeToToggle: phase < dimensions.activeDuration ? dimensions.activeDuration - phase : dimensions.period - phase };
}
export function createLaserBarrierCollisionBox({ x = 0, y = 0, z = 0 } = {}, state = { beamY: 0 }, dimensions = LASER_BARRIER_DIMENSIONS) {
  const values = [x, y, z, state.beamY, dimensions.width, dimensions.thickness, dimensions.depth];
  if (!values.every(Number.isFinite) || dimensions.width <= 0 || dimensions.thickness <= 0 || dimensions.depth <= 0) throw new RangeError('Laser transform and dimensions must be valid');
  return { center: { x, y: y + state.beamY, z }, halfSize: { x: dimensions.width / 2, y: dimensions.thickness / 2, z: dimensions.depth / 2 }, axes: [{ x: 1, y: 0, z: 0 }, { x: 0, y: 1, z: 0 }, { x: 0, y: 0, z: 1 }] };
}

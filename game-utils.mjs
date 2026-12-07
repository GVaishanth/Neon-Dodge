/**
 * Return a uniformly distributed random number in the half-open interval
 * [min, max). Accept an injectable source to make gameplay tests deterministic.
 */
export function rand(min, max, random = Math.random) {
  if (!Number.isFinite(min) || !Number.isFinite(max) || max < min) {
    throw new RangeError('rand expects finite bounds with max >= min');
  }
  const sample = random();
  if (!Number.isFinite(sample) || sample < 0 || sample >= 1) {
    throw new RangeError('rand source must return a finite value in [0, 1)');
  }
  return min + (max - min) * sample;
}

function wrapUnit(value) {
  return ((value % 1) + 1) % 1;
}

/**
 * Scrolls a repeating Three.js texture along its U axis using elapsed seconds.
 * The helper changes only the texture transform; it does not touch simulation
 * state, geometry, material compilation, or gameplay timing.
 */
export function attachUvScrolling(texture, {
  speed = 12,
  repeatDistance = 48,
  direction = -1
} = {}) {
  if (!texture || !texture.offset || typeof texture.offset.x !== 'number') {
    throw new TypeError('ND-G08 requires a Three.js texture with an offset vector');
  }
  if (!Number.isFinite(speed) || speed < 0) {
    throw new RangeError('ND-G08 scroll speed must be a finite non-negative number');
  }
  if (!Number.isFinite(repeatDistance) || repeatDistance <= 0) {
    throw new RangeError('ND-G08 repeat distance must be a finite positive number');
  }
  if (direction !== -1 && direction !== 1) {
    throw new RangeError('ND-G08 scroll direction must be -1 or 1');
  }

  const initialOffset = texture.offset.x;

  return Object.freeze({
    setTime(seconds) {
      if (!Number.isFinite(seconds) || seconds < 0) return;
      const travelledDistance = seconds * speed;
      const offsetDelta = (travelledDistance / repeatDistance) % 1;
      texture.offset.x = wrapUnit(initialOffset + direction * offsetDelta);
      if (typeof texture.updateMatrix === 'function') texture.updateMatrix();
    },
    setSpeed(nextSpeed) {
      if (Number.isFinite(nextSpeed) && nextSpeed >= 0) speed = nextSpeed;
    }
  });
}

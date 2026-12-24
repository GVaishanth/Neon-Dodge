export const PLAYER_POV = Object.freeze({
  halfWidth: 0.42,
  halfHeight: 0.36,
  halfDepth: 0.65,
  forwardOffset: 1.7,
  maxCenterRadius: 4.45
});

export const ENVELOPE_SCALE = 0.9;
export const ENVELOPE_BASE_HALF_SIZE = Object.freeze({ x: 1.2, y: 0.74, z: 0.22 });
export const ENVELOPE_HALF_SIZE = Object.freeze({
  x: ENVELOPE_BASE_HALF_SIZE.x * ENVELOPE_SCALE,
  y: ENVELOPE_BASE_HALF_SIZE.y * ENVELOPE_SCALE,
  z: ENVELOPE_BASE_HALF_SIZE.z * ENVELOPE_SCALE
});
export const CORE_HIT_RADIUS = 0.56;

export function playerAabb(player, pov = PLAYER_POV) {
  return {
    center: { x: player.x, y: player.y, z: player.z + pov.forwardOffset },
    halfSize: { x: pov.halfWidth, y: pov.halfHeight, z: pov.halfDepth }
  };
}

export function packetAabb(packet) {
  const angle = packet.rotationZ || 0;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return {
    center: { x: packet.x, y: packet.y, z: packet.z },
    halfSize: {
      x: (cos * packet.w + sin * packet.h) / 2,
      y: (sin * packet.w + cos * packet.h) / 2,
      z: packet.d / 2
    }
  };
}

export function aabbIntersects(a, b) {
  return ['x', 'y', 'z'].every(axis =>
    Math.abs(a.center[axis] - b.center[axis]) <= a.halfSize[axis] + b.halfSize[axis]
  );
}

export function rotatedBoxIntersectsAabb(aabb, box) {
  const angle = box.rotationZ || 0;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dx = box.x - aabb.center.x;
  const dy = box.y - aabb.center.y;
  const packetHalfWidth = box.w / 2;
  const packetHalfHeight = box.h / 2;
  const packetExtentX = Math.abs(cos) * packetHalfWidth + Math.abs(sin) * packetHalfHeight;
  const packetExtentY = Math.abs(sin) * packetHalfWidth + Math.abs(cos) * packetHalfHeight;

  if (Math.abs(dx) > aabb.halfSize.x + packetExtentX) return false;
  if (Math.abs(dy) > aabb.halfSize.y + packetExtentY) return false;

  const alongPacketX = Math.abs(dx * cos + dy * sin);
  const alongPacketY = Math.abs(-dx * sin + dy * cos);
  const playerExtentOnPacketX = aabb.halfSize.x * Math.abs(cos) + aabb.halfSize.y * Math.abs(sin);
  const playerExtentOnPacketY = aabb.halfSize.x * Math.abs(sin) + aabb.halfSize.y * Math.abs(cos);

  if (alongPacketX > packetHalfWidth + playerExtentOnPacketX) return false;
  if (alongPacketY > packetHalfHeight + playerExtentOnPacketY) return false;
  return Math.abs(box.z - aabb.center.z) <= aabb.halfSize.z + box.d / 2;
}

const dot = (a, b) => a.x * b.x + a.y * b.y + a.z * b.z;
const cross = (a, b) => ({
  x: a.y * b.z - a.z * b.y,
  y: a.z * b.x - a.x * b.z,
  z: a.x * b.y - a.y * b.x
});
const lengthSquared = v => dot(v, v);
const WORLD_AXES = Object.freeze([
  Object.freeze({ x: 1, y: 0, z: 0 }),
  Object.freeze({ x: 0, y: 1, z: 0 }),
  Object.freeze({ x: 0, y: 0, z: 1 })
]);

function projectionRadius(box, axis) {
  return box.halfSize.x * Math.abs(dot(box.axes[0], axis)) +
    box.halfSize.y * Math.abs(dot(box.axes[1], axis)) +
    box.halfSize.z * Math.abs(dot(box.axes[2], axis));
}

/** Full 15-axis separating-axis test for two oriented 3D boxes. */
export function obbIntersectsObb(a, b) {
  const delta = {
    x: b.center.x - a.center.x,
    y: b.center.y - a.center.y,
    z: b.center.z - a.center.z
  };
  const axes = [
    ...a.axes,
    ...b.axes,
    ...a.axes.flatMap(axisA => b.axes.map(axisB => cross(axisA, axisB)))
  ];

  for (const axis of axes) {
    if (lengthSquared(axis) < 1e-10) continue;
    const distance = Math.abs(dot(delta, axis));
    if (distance > projectionRadius(a, axis) + projectionRadius(b, axis) + 1e-9) return false;
  }
  return true;
}

/** Separating-axis test between an oriented box and an axis-aligned box. */
export function obbIntersectsAabb(obb, aabb) {
  const aligned = { center: aabb.center, halfSize: aabb.halfSize, axes: WORLD_AXES };
  return obbIntersectsObb(obb, aligned);
}

/** Closest-point sphere test in the local axes of an oriented box. */
export function sphereIntersectsObb(sphere, radius, box) {
  const delta = {
    x: sphere.x - box.center.x,
    y: sphere.y - box.center.y,
    z: sphere.z - box.center.z
  };
  let distanceSquared = 0;
  for (let i = 0; i < 3; i += 1) {
    const axis = box.axes[i];
    const projected = dot(delta, axis);
    const half = box.halfSize[['x', 'y', 'z'][i]];
    const excess = Math.max(0, Math.abs(projected) - half);
    distanceSquared += excess * excess;
  }
  return distanceSquared <= radius * radius;
}

export function obbRadiusInDirection(box, direction) {
  return projectionRadius(box, direction);
}

export function sphereIntersectsAabb(sphere, radius, box) {
  let distanceSquared = 0;
  for (const axis of ['x', 'y', 'z']) {
    const min = box.center[axis] - box.halfSize[axis];
    const max = box.center[axis] + box.halfSize[axis];
    const closest = Math.max(min, Math.min(max, sphere[axis]));
    const delta = sphere[axis] - closest;
    distanceSquared += delta * delta;
  }
  return distanceSquared <= radius * radius;
}

export function clampToRadius(x, y, maxRadius = PLAYER_POV.maxCenterRadius) {
  const radius = Math.hypot(x, y);
  if (radius <= maxRadius || radius === 0) return { x, y };
  const scale = maxRadius / radius;
  return { x: x * scale, y: y * scale };
}

/**
 * Tests the path between two player OBB positions against a stationary OBB.
 * Substeps are based on travel distance so a fast frame cannot skip a thin
 * obstacle. The current orientation is used for each sample; frame-to-frame
 * attitude changes are small because the flight integrator clamps its timestep.
 */
export function sweptObbIntersectsObb(start, end, target, maxStep = 0.2) {
  if (!Number.isFinite(maxStep) || maxStep <= 0) {
    throw new RangeError('Sweep step must be a finite positive number');
  }
  const delta = {
    x: end.center.x - start.center.x,
    y: end.center.y - start.center.y,
    z: end.center.z - start.center.z
  };
  const distance = Math.hypot(delta.x, delta.y, delta.z);
  const steps = Math.max(1, Math.ceil(distance / maxStep));

  for (let index = 0; index <= steps; index += 1) {
    const amount = index / steps;
    const sample = {
      center: {
        x: start.center.x + delta.x * amount,
        y: start.center.y + delta.y * amount,
        z: start.center.z + delta.z * amount
      },
      halfSize: end.halfSize,
      axes: end.axes
    };
    if (obbIntersectsObb(sample, target)) return true;
  }
  return false;
}

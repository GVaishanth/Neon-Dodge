export const PLAYER_POV = Object.freeze({
  halfWidth: 0.42,
  halfHeight: 0.36,
  halfDepth: 0.65,
  forwardOffset: 1.7,
  maxCenterRadius: 4.45
});

export const CORE_HIT_RADIUS = 0.56;

export function playerAabb(player, pov = PLAYER_POV) {
  return {
    center: {
      x: player.x,
      y: player.y,
      z: player.z + pov.forwardOffset
    },
    halfSize: {
      x: pov.halfWidth,
      y: pov.halfHeight,
      z: pov.halfDepth
    }
  };
}

export function packetAabb(packet) {
  // The packet rotates around the cable axis. Use its rotated cross-section
  // bounds so the collider always encloses the visible rectangular body.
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
  const axes = ['x', 'y', 'z'];
  return axes.every(axis =>
    Math.abs(a.center[axis] - b.center[axis]) <=
    a.halfSize[axis] + b.halfSize[axis]
  );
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

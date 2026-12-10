/**
 * Renderer-independent lifecycle manager for every obstacle family.
 * Rendering and collision remain owned by the game; this module owns identity,
 * active/resolved state, elapsed lifetime, warning selection and pruning.
 */
export function createObstacleSystem({ maxActive = 96 } = {}) {
  if (!Number.isInteger(maxActive) || maxActive < 1) {
    throw new RangeError('Obstacle capacity must be a positive integer');
  }
  return { active: [], nextId: 1, maxActive };
}

function assertSystem(system) {
  if (!system || !Array.isArray(system.active) || !Number.isInteger(system.nextId)) {
    throw new TypeError('A valid obstacle system is required');
  }
}

export function registerObstacle(system, obstacle, type = 'generic') {
  assertSystem(system);
  if (!obstacle || typeof obstacle !== 'object' || Array.isArray(obstacle)) {
    throw new TypeError('Obstacle must be an object');
  }
  if (typeof type !== 'string' || !type.trim()) {
    throw new TypeError('Obstacle type must be a non-empty string');
  }
  if (system.active.length >= system.maxActive) {
    throw new RangeError('Obstacle capacity reached');
  }
  for (const axis of ['x', 'y', 'z']) {
    if (!Number.isFinite(obstacle[axis])) {
      throw new RangeError(`Obstacle ${axis} position must be finite`);
    }
  }
  if (obstacle.id !== undefined && system.active.some(item => item.id === obstacle.id)) {
    throw new RangeError('Obstacle id must be unique');
  }
  obstacle.id = obstacle.id ?? system.nextId++;
  obstacle.type = type;
  obstacle.status = 'active';
  obstacle.age = 0;
  obstacle.resolution = null;
  system.active.push(obstacle);
  return obstacle;
}

export function tickObstacleSystem(system, deltaTime, updateObstacle) {
  assertSystem(system);
  if (!Number.isFinite(deltaTime) || deltaTime <= 0) return system.active;
  for (const obstacle of system.active) {
    if (obstacle.status !== 'active') continue;
    obstacle.age += deltaTime;
    if (typeof updateObstacle === 'function') updateObstacle(obstacle, deltaTime);
  }
  return system.active;
}

export function resolveObstacle(system, obstacleId, reason = 'resolved') {
  assertSystem(system);
  if (typeof reason !== 'string' || !reason.trim()) {
    throw new TypeError('Resolution reason must be a non-empty string');
  }
  const obstacle = system.active.find(item => item.id === obstacleId);
  if (!obstacle || obstacle.status !== 'active') return false;
  obstacle.status = 'resolved';
  obstacle.resolution = reason;
  return true;
}

export function getNearestObstacleAhead(system, referenceZ, maxDistance = Infinity) {
  assertSystem(system);
  if (!Number.isFinite(referenceZ) || Number.isNaN(maxDistance) || maxDistance < 0) {
    throw new RangeError('Warning position and range must be valid');
  }
  let nearest = null;
  let nearestDistance = maxDistance;
  for (const obstacle of system.active) {
    if (obstacle.status !== 'active') continue;
    const distance = obstacle.z - referenceZ;
    if (distance >= 0 && distance <= nearestDistance) {
      nearest = obstacle;
      nearestDistance = distance;
    }
  }
  return nearest;
}

/** Remove resolved obstacles and any active obstacles selected by the caller. */
export function pruneObstacleSystem(system, shouldRemove = () => false) {
  assertSystem(system);
  if (typeof shouldRemove !== 'function') {
    throw new TypeError('Obstacle pruning predicate must be a function');
  }
  const removed = [];
  for (let index = system.active.length - 1; index >= 0; index -= 1) {
    const obstacle = system.active[index];
    if (obstacle.status !== 'active' || shouldRemove(obstacle)) {
      removed.unshift(obstacle);
      system.active.splice(index, 1);
    }
  }
  return removed;
}

export function clearObstacleSystem(system) {
  assertSystem(system);
  return system.active.splice(0, system.active.length);
}

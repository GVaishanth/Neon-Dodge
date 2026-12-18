export const RUN_MILESTONES = Object.freeze([
  Object.freeze({ id: 'routing', distance: 1200, label: 'ROUTING CHECKPOINT' }),
  Object.freeze({ id: 'traffic', distance: 2400, label: 'TRAFFIC CHECKPOINT' }),
  Object.freeze({ id: 'overdrive', distance: 3600, label: 'OVERDRIVE CHECKPOINT' }),
  Object.freeze({ id: 'core-nexus', distance: 4800, label: 'CORE NEXUS CHECKPOINT' }),
  Object.freeze({ id: 'destination', distance: 6000, label: 'DESTINATION CHECKPOINT' })
]);

export const RUN_ACHIEVEMENTS = Object.freeze([
  Object.freeze({ id: 'first-signal', title: 'FIRST SIGNAL', description: 'Collect your first data core.' }),
  Object.freeze({ id: 'core-collector', title: 'CORE COLLECTOR', description: 'Collect 10 data cores in one run.' }),
  Object.freeze({ id: 'needle-threader', title: 'NEEDLE THREADER', description: 'Earn 5 near-miss rewards in one run.' }),
  Object.freeze({ id: 'hazard-navigator', title: 'HAZARD NAVIGATOR', description: 'Clear 5 set-piece encounters in one run.' }),
  Object.freeze({ id: 'clean-link', title: 'CLEAN LINK', description: 'Reach 1.2 km without taking damage.' }),
  Object.freeze({ id: 'full-link', title: 'FULL LINK', description: 'Complete the full 6 km route.' })
]);

const ACHIEVEMENT_BY_ID = new Map(RUN_ACHIEVEMENTS.map(item => [item.id, item]));
const OBJECTIVES = Object.freeze([
  Object.freeze({ id: 'cores', label: 'COLLECT DATA CORES', target: 10, unit: 'CORES' }),
  Object.freeze({ id: 'near-misses', label: 'THREAD NEAR MISSES', target: 5, unit: 'NEAR MISSES' }),
  Object.freeze({ id: 'encounters', label: 'CLEAR SET-PIECE HAZARDS', target: 5, unit: 'HAZARDS' }),
  Object.freeze({ id: 'distance', label: 'REACH THE DESTINATION', target: 6000, unit: 'METRES' })
]);

export function createRunProgressState() {
  return {
    distance: 0,
    integrity: 100,
    coresCollected: 0,
    nearMisses: 0,
    encountersCleared: 0,
    milestones: [],
    achievements: [],
    completed: false
  };
}

function unlock(state, ids) {
  const newlyUnlocked = [];
  for (const id of ids) {
    if (state.achievements.includes(id)) continue;
    const achievement = ACHIEVEMENT_BY_ID.get(id);
    if (!achievement) continue;
    state.achievements.push(id);
    newlyUnlocked.push(achievement);
  }
  return newlyUnlocked;
}

export function recordRunEvent(state, event) {
  if (!state || !event || !['core', 'near-miss', 'encounter-clear'].includes(event.type)) {
    throw new TypeError('A valid run state and supported event type are required');
  }

  if (event.type === 'core') state.coresCollected += 1;
  if (event.type === 'near-miss') state.nearMisses += 1;
  if (event.type === 'encounter-clear') state.encountersCleared += 1;

  const ids = [];
  if (state.coresCollected >= 1) ids.push('first-signal');
  if (state.coresCollected >= 10) ids.push('core-collector');
  if (state.nearMisses >= 5) ids.push('needle-threader');
  if (state.encountersCleared >= 5) ids.push('hazard-navigator');
  return unlock(state, ids);
}

export function advanceRunProgress(state, distance, integrity) {
  if (!state || !Number.isFinite(distance) || distance < 0 ||
      !Number.isFinite(integrity) || integrity < 0 || integrity > 100) {
    throw new RangeError('Run distance and integrity must be valid non-negative values');
  }
  state.distance = Math.max(state.distance, Math.min(6000, distance));
  state.integrity = Math.min(state.integrity, integrity);

  const newMilestones = [];
  for (const milestone of RUN_MILESTONES) {
    if (state.distance < milestone.distance || state.milestones.includes(milestone.id)) continue;
    state.milestones.push(milestone.id);
    newMilestones.push(milestone);
  }

  const newlyUnlocked = state.distance >= 1200 && state.integrity === 100
    ? unlock(state, ['clean-link'])
    : [];

  return { newMilestones, newlyUnlocked };
}

export function finishRunProgress(state, completed = false) {
  if (!state) throw new TypeError('A run progress state is required');
  state.completed = Boolean(completed && state.distance >= 6000);
  return state.completed ? unlock(state, ['full-link']) : [];
}

export function getRunProgressView(state) {
  if (!state) throw new TypeError('A run progress state is required');
  const objective = OBJECTIVES.find(item => {
    if (item.id === 'cores') return state.coresCollected < item.target;
    if (item.id === 'near-misses') return state.nearMisses < item.target;
    if (item.id === 'encounters') return state.encountersCleared < item.target;
    return state.distance < item.target;
  }) ?? null;
  if (!objective) return { label: 'ALL OBJECTIVES COMPLETE', progress: 1, count: 1, target: 1, unit: 'DONE' };

  const count = objective.id === 'cores' ? state.coresCollected
    : objective.id === 'near-misses' ? state.nearMisses
      : objective.id === 'encounters' ? state.encountersCleared
        : Math.floor(state.distance);
  return {
    label: objective.label,
    progress: Math.min(1, count / objective.target),
    count: Math.min(objective.target, count),
    target: objective.target,
    unit: objective.unit
  };
}

export function getRunAchievements(state) {
  if (!state) throw new TypeError('A run progress state is required');
  return state.achievements.map(id => ACHIEVEMENT_BY_ID.get(id)).filter(Boolean);
}

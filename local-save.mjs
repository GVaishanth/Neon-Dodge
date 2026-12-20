import { RUN_ACHIEVEMENTS } from './run-progress.mjs';

export const SAVE_DATA_KEY = 'nd-save-v1';
export const LEGACY_BEST_KEY = 'nd-best';
export const SAVE_DATA_VERSION = 1;

const ACHIEVEMENT_IDS = new Set(RUN_ACHIEVEMENTS.map(item => item.id));

export function createDefaultSaveData(bestScore = 0) {
  return {
    version: SAVE_DATA_VERSION,
    totalRuns: 0,
    completedRuns: 0,
    bestScore: finiteCount(bestScore),
    bestDistance: 0,
    totalDistance: 0,
    totalCores: 0,
    totalNearMisses: 0,
    totalEncounters: 0,
    unlockedAchievements: []
  };
}

function finiteCount(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function readNumber(storage, key) {
  if (!storage) return 0;
  try {
    const value = Number(storage.getItem(key));
    return finiteCount(value);
  } catch {
    return 0;
  }
}

function normaliseSaveData(value, legacyBest = 0) {
  const defaults = createDefaultSaveData(legacyBest);
  if (!value || typeof value !== 'object' || Array.isArray(value) || value.version !== SAVE_DATA_VERSION) {
    return defaults;
  }
  const achievements = Array.isArray(value.unlockedAchievements)
    ? [...new Set(value.unlockedAchievements.filter(id => ACHIEVEMENT_IDS.has(id)))]
    : [];
  return {
    version: SAVE_DATA_VERSION,
    totalRuns: finiteCount(value.totalRuns),
    completedRuns: Math.min(finiteCount(value.completedRuns), finiteCount(value.totalRuns)),
    bestScore: Math.max(defaults.bestScore, finiteCount(value.bestScore)),
    bestDistance: Math.min(6000, finiteCount(value.bestDistance)),
    totalDistance: finiteCount(value.totalDistance),
    totalCores: finiteCount(value.totalCores),
    totalNearMisses: finiteCount(value.totalNearMisses),
    totalEncounters: finiteCount(value.totalEncounters),
    unlockedAchievements: achievements
  };
}

export function loadSaveData(storage) {
  const legacyBest = readNumber(storage, LEGACY_BEST_KEY);
  if (!storage) return createDefaultSaveData(legacyBest);
  try {
    const raw = storage.getItem(SAVE_DATA_KEY);
    if (raw === null) return createDefaultSaveData(legacyBest);
    return normaliseSaveData(JSON.parse(raw), legacyBest);
  } catch {
    return createDefaultSaveData(legacyBest);
  }
}

export function saveFinishedRun(storage, summary) {
  if (!summary || !Number.isFinite(summary.score) || summary.score < 0 ||
      !Number.isFinite(summary.distance) || summary.distance < 0 ||
      !Number.isFinite(summary.integrity) || summary.integrity < 0 || summary.integrity > 100) {
    throw new TypeError('A valid completed run summary is required');
  }
  const current = loadSaveData(storage);
  const achievements = Array.isArray(summary.achievements)
    ? summary.achievements.filter(item => item && item.unlocked && ACHIEVEMENT_IDS.has(item.id)).map(item => item.id)
    : [];
  const next = {
    ...current,
    totalRuns: current.totalRuns + 1,
    completedRuns: current.completedRuns + (summary.completed ? 1 : 0),
    bestScore: Math.max(current.bestScore, finiteCount(summary.score)),
    bestDistance: Math.max(current.bestDistance, Math.min(6000, finiteCount(summary.distance))),
    totalDistance: current.totalDistance + finiteCount(summary.distance),
    totalCores: current.totalCores + finiteCount(summary.cores),
    totalNearMisses: current.totalNearMisses + finiteCount(summary.nearMisses),
    totalEncounters: current.totalEncounters + finiteCount(summary.encounters),
    unlockedAchievements: [...new Set([...current.unlockedAchievements, ...achievements])]
  };
  let persisted = false;
  if (storage) {
    try {
      storage.setItem(SAVE_DATA_KEY, JSON.stringify(next));
      persisted = true;
    } catch {
      persisted = false;
    }
    try {
      storage.setItem(LEGACY_BEST_KEY, String(next.bestScore));
    } catch {
      // The versioned save remains authoritative if the legacy mirror cannot be written.
    }
  }
  return { data: next, persisted };
}

import { RUN_ACHIEVEMENTS } from './run-progress.mjs';

export function getRunSummary(state, score) {
  if (!state || !Number.isFinite(score) || score < 0) {
    throw new TypeError('A valid run state and non-negative score are required');
  }
  const unlocked = new Set(state.achievements);
  return {
    score: Math.floor(score),
    distance: Math.floor(Math.min(6000, Math.max(0, state.distance))),
    integrity: Math.round(Math.min(100, Math.max(0, state.integrity))),
    cores: state.coresCollected,
    nearMisses: state.nearMisses,
    encounters: state.encountersCleared,
    checkpoints: state.milestones.length,
    achievementsEarned: unlocked.size,
    achievementsTotal: RUN_ACHIEVEMENTS.length,
    completed: Boolean(state.completed),
    achievements: RUN_ACHIEVEMENTS.map(item => ({
      id: item.id,
      title: item.title,
      description: item.description,
      unlocked: unlocked.has(item.id)
    }))
  };
}

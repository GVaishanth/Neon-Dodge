import test from 'node:test';
import assert from 'node:assert/strict';
import {
  SAVE_DATA_KEY,
  LEGACY_BEST_KEY,
  createDefaultSaveData,
  loadSaveData,
  saveFinishedRun
} from '../local-save.mjs';

function memoryStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    value(key) { return values.get(key); }
  };
}

const run = (overrides = {}) => ({
  score: 420,
  distance: 1800,
  integrity: 76,
  cores: 3,
  nearMisses: 2,
  encounters: 1,
  completed: false,
  achievements: [{ id: 'first-signal', unlocked: true }, { id: 'fake-id', unlocked: true }],
  ...overrides
});

test('creates a versioned empty career record', () => {
  assert.deepEqual(createDefaultSaveData(250), {
    version: 1, totalRuns: 0, completedRuns: 0, bestScore: 250,
    bestDistance: 0, totalDistance: 0, totalCores: 0,
    totalNearMisses: 0, totalEncounters: 0, unlockedAchievements: []
  });
});

test('migrates the legacy personal best without losing its value', () => {
  const storage = memoryStorage({ [LEGACY_BEST_KEY]: '725' });
  const data = loadSaveData(storage);
  assert.equal(data.bestScore, 725);
  assert.equal(data.version, 1);
  assert.equal(data.totalRuns, 0);
});

test('loads and sanitises versioned saves and keeps the higher legacy best', () => {
  const storage = memoryStorage({
    [LEGACY_BEST_KEY]: '900',
    [SAVE_DATA_KEY]: JSON.stringify({
      version: 1, totalRuns: 4, completedRuns: 2, bestScore: 650,
      bestDistance: 9000, totalDistance: 7200, totalCores: 8,
      totalNearMisses: 3, totalEncounters: 2,
      unlockedAchievements: ['first-signal', 'first-signal', 'unknown']
    })
  });
  const data = loadSaveData(storage);
  assert.equal(data.bestScore, 900);
  assert.equal(data.bestDistance, 6000);
  assert.equal(data.completedRuns, 2);
  assert.deepEqual(data.unlockedAchievements, ['first-signal']);
});

test('records finished runs and aggregates lifetime statistics', () => {
  const storage = memoryStorage({ [LEGACY_BEST_KEY]: '200' });
  const first = saveFinishedRun(storage, run());
  assert.equal(first.persisted, true);
  assert.equal(first.data.totalRuns, 1);
  assert.equal(first.data.bestScore, 420);
  assert.equal(first.data.totalDistance, 1800);
  assert.equal(first.data.totalCores, 3);
  assert.deepEqual(first.data.unlockedAchievements, ['first-signal']);
  assert.equal(storage.value(LEGACY_BEST_KEY), '420');

  const second = saveFinishedRun(storage, run({
    score: 300, distance: 6000, cores: 1, completed: true,
    achievements: [{ id: 'full-link', unlocked: true }]
  }));
  assert.equal(second.data.totalRuns, 2);
  assert.equal(second.data.completedRuns, 1);
  assert.equal(second.data.bestScore, 420);
  assert.equal(second.data.bestDistance, 6000);
  assert.equal(second.data.totalDistance, 7800);
  assert.deepEqual(second.data.unlockedAchievements, ['first-signal', 'full-link']);
});

test('corrupt data safely falls back to the legacy personal best', () => {
  const storage = memoryStorage({ [LEGACY_BEST_KEY]: '333', [SAVE_DATA_KEY]: '{bad json' });
  const data = loadSaveData(storage);
  assert.equal(data.bestScore, 333);
  assert.equal(data.totalRuns, 0);
});

test('storage failures do not crash the game save flow', () => {
  const blocked = {
    getItem() { throw new Error('storage blocked'); },
    setItem() { throw new Error('storage blocked'); }
  };
  assert.equal(loadSaveData(blocked).bestScore, 0);
  const result = saveFinishedRun(blocked, run());
  assert.equal(result.persisted, false);
  assert.equal(result.data.totalRuns, 1);
});

test('rejects invalid run summaries', () => {
  const storage = memoryStorage();
  assert.throws(() => saveFinishedRun(storage, null), TypeError);
  assert.throws(() => saveFinishedRun(storage, run({ integrity: 101 })), TypeError);
  assert.throws(() => saveFinishedRun(storage, run({ distance: -1 })), TypeError);
});

test('versioned career record survives a storage round trip', () => {
  const storage = memoryStorage();
  saveFinishedRun(storage, run({ score: 1500, distance: 3100, completed: false }));
  const restored = loadSaveData(storage);
  assert.equal(restored.totalRuns, 1);
  assert.equal(restored.bestScore, 1500);
  assert.equal(restored.bestDistance, 3100);
  assert.equal(restored.totalCores, 3);
  assert.deepEqual(restored.unlockedAchievements, ['first-signal']);
});

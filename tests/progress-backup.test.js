import test from "node:test";
import assert from "node:assert/strict";
import { applyProgressBackup, createProgressBackup, validateProgressBackup } from "../src/utils/progressBackup.js";

const games = [{ slug: "snake", title: "Snake" }, { slug: "tetris", title: "Tetris" }];
function makeStorage(initial = {}) {
  const values = new Map(Object.entries(initial));
  return {
    values,
    getItem(key) { return values.has(key) ? values.get(key) : null; },
    setItem(key, value) { values.set(key, String(value)); },
    removeItem(key) { values.delete(key); },
  };
}

test("progress export round-trips favorites, recents, scores, runs and preferences", () => {
  const storage = makeStorage({
    gv_favorite_games: '["tetris","snake"]',
    gv_recent_games: '[{"slug":"snake","playedAt":200},{"slug":"tetris","playedAt":100}]',
    gv_best_Snake: "42",
    gv_history_Snake: '[{"score":42,"completedAt":200}]',
    gv_sound_enabled: "false",
    gv_pause_on_focus_loss: "true",
    gv_high_contrast: "true",
  });
  const backup = createProgressBackup(storage, games);
  const parsed = JSON.parse(backup);
  assert.equal(parsed.schema, "gamevault.progress");
  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.progress.favorites, ["tetris", "snake"]);
  assert.deepEqual(parsed.progress.recentGames, [{ slug: "snake", playedAt: 200 }, { slug: "tetris", playedAt: 100 }]);
  assert.equal(parsed.progress.bestScores.Snake, 42);
  assert.deepEqual(parsed.progress.runHistory.Snake, [{ score: 42, completedAt: 200 }]);
  assert.deepEqual(parsed.preferences, { soundEnabled: false, pauseOnFocusLoss: true, highContrast: true });

  const restored = makeStorage({ gv_favorite_games: "[]" });
  assert.deepEqual(applyProgressBackup(backup, restored, games), { ok: true });
  assert.equal(restored.getItem("gv_favorite_games"), '["tetris","snake"]');
  assert.equal(restored.getItem("gv_best_Snake"), "42");
  assert.equal(restored.getItem("gv_history_Snake"), '[{"score":42,"completedAt":200}]');
  assert.equal(restored.getItem("gv_high_contrast"), "true");
});

test("older version-one backups without high contrast restore the default preference", () => {
  const storage = makeStorage({ gv_high_contrast: "true" });
  const backup = {
    schema: "gamevault.progress",
    version: 1,
    progress: { favorites: [], recentGames: [], bestScores: {}, runHistory: {} },
    preferences: { soundEnabled: true, pauseOnFocusLoss: true },
  };
  assert.deepEqual(applyProgressBackup(backup, storage, games), { ok: true });
  assert.equal(storage.getItem("gv_high_contrast"), "false");
});

test("unsupported versions and malformed fields are rejected without changing saved progress", () => {
  const storage = makeStorage({ gv_favorite_games: '["snake"]', gv_best_Snake: "88" });
  const invalid = {
    schema: "gamevault.progress",
    version: 9,
    progress: { favorites: [], recentGames: [], bestScores: {}, runHistory: {} },
    preferences: { soundEnabled: true, pauseOnFocusLoss: true, highContrast: false },
  };
  assert.equal(validateProgressBackup(invalid, games).ok, false);
  assert.equal(applyProgressBackup(invalid, storage, games).ok, false);
  const malformed = {
    ...invalid,
    version: 1,
    progress: { favorites: ["not-a-game"], recentGames: [], bestScores: {}, runHistory: {} },
  };
  assert.equal(applyProgressBackup(malformed, storage, games).ok, false);
  assert.equal(storage.getItem("gv_favorite_games"), '["snake"]');
  assert.equal(storage.getItem("gv_best_Snake"), "88");
});

test("a storage failure rolls back keys already written during import", () => {
  const values = new Map([["gv_favorite_games", '["snake"]'], ["gv_recent_games", "[]"]]);
  let failNext = false;
  const storage = {
    getItem(key) { return values.get(key) ?? null; },
    setItem(key, value) {
      if (failNext) { failNext = false; throw new Error("quota exceeded"); }
      values.set(key, String(value));
      if (key === "gv_favorite_games") failNext = true;
    },
    removeItem(key) { values.delete(key); },
  };
  const backup = {
    schema: "gamevault.progress",
    version: 1,
    progress: { favorites: ["tetris"], recentGames: [], bestScores: {}, runHistory: {} },
    preferences: { soundEnabled: false, pauseOnFocusLoss: false, highContrast: true },
  };
  const result = applyProgressBackup(backup, storage, games);
  assert.equal(result.ok, false);
  assert.equal(values.get("gv_favorite_games"), '["snake"]');
  assert.equal(values.get("gv_recent_games"), "[]");
});

test("progress export skips malformed stored records rather than copying corrupted values", () => {
  const storage = makeStorage({
    gv_favorite_games: '["unknown","snake","snake"]',
    gv_recent_games: '[{"slug":"unknown"},{"slug":"tetris","playedAt":-1},{"slug":"snake","playedAt":5}]',
    gv_best_Snake: '"not-a-score"',
    gv_history_Snake: '[{"score":"bad","completedAt":1}]',
  });
  const backup = JSON.parse(createProgressBackup(storage, games));
  assert.deepEqual(backup.progress.favorites, ["snake"]);
  assert.deepEqual(backup.progress.recentGames, [{ slug: "snake", playedAt: 5 }]);
  assert.deepEqual(backup.progress.bestScores, {});
  assert.deepEqual(backup.progress.runHistory, {});
});

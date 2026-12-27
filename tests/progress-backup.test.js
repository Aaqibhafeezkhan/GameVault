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
    gv_master_volume: "35",
  });
  const backup = createProgressBackup(storage, games);
  const parsed = JSON.parse(backup);
  assert.equal(parsed.schema, "gamevault.progress");
  assert.equal(parsed.version, 1);
  assert.deepEqual(parsed.progress.favorites, ["tetris", "snake"]);
  assert.deepEqual(parsed.progress.recentGames, [{ slug: "snake", playedAt: 200 }, { slug: "tetris", playedAt: 100 }]);
  assert.equal(parsed.progress.bestScores.Snake, 42);
  assert.deepEqual(parsed.progress.runHistory.Snake, [{ score: 42, completedAt: 200 }]);
  assert.deepEqual(parsed.preferences, { soundEnabled: false, pauseOnFocusLoss: true, highContrast: true, masterVolume: 35 });

  const restored = makeStorage({ gv_favorite_games: "[]" });
  assert.deepEqual(applyProgressBackup(backup, restored, games), { ok: true });
  assert.equal(restored.getItem("gv_favorite_games"), '["tetris","snake"]');
  assert.equal(restored.getItem("gv_best_Snake"), "42");
  assert.equal(restored.getItem("gv_history_Snake"), '[{"score":42,"completedAt":200}]');
  assert.equal(restored.getItem("gv_high_contrast"), "true");
  assert.equal(restored.getItem("gv_master_volume"), "35");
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

function backupWithVolume(...volume) {
  return {
    schema: "gamevault.progress",
    version: 1,
    progress: { favorites: [], recentGames: [], bestScores: {}, runHistory: {} },
    preferences: { soundEnabled: true, pauseOnFocusLoss: true, highContrast: false, ...(volume.length ? { masterVolume: volume[0] } : {}) },
  };
}

test("progress export writes a valid master volume whatever is stored", () => {
  for (const [stored, expected] of [[undefined, 100], ["0", 0], ["42.6", 43], ["250", 100], ["-5", 0], ['"loud"', 100], ["{", 100]]) {
    const storage = makeStorage(stored === undefined ? {} : { gv_master_volume: stored });
    assert.equal(JSON.parse(createProgressBackup(storage, games)).preferences.masterVolume, expected, String(stored));
  }
});

test("importing a backup keeps the master volume between 0 and 100", () => {
  for (const [volume, expected] of [[0, "0"], [55, "55"], [100, "100"], [101, "100"], [-1, "0"], [12.4, "12"]]) {
    const storage = makeStorage({ gv_master_volume: "70" });
    assert.deepEqual(applyProgressBackup(backupWithVolume(volume), storage, games), { ok: true });
    assert.equal(storage.getItem("gv_master_volume"), expected);
  }
});

test("a version-one backup without a master volume restores the default", () => {
  const storage = makeStorage({ gv_master_volume: "20" });
  assert.deepEqual(applyProgressBackup(backupWithVolume(), storage, games), { ok: true });
  assert.equal(storage.getItem("gv_master_volume"), "100");
});

test("a master volume that is not a number is rejected without changing storage", () => {
  for (const volume of ["50", null, true, [50], NaN]) {
    const storage = makeStorage({ gv_master_volume: "20", gv_sound_enabled: "false" });
    assert.deepEqual(applyProgressBackup(backupWithVolume(volume), storage, games), { ok: false, error: "A saved preference is invalid." });
    assert.deepEqual([...storage.values], [["gv_master_volume", "20"], ["gv_sound_enabled", "false"]]);
  }
});

test("the master volume is rolled back when a later write fails", () => {
  for (const before of ["20", null]) {
    const storage = makeStorage(before === null ? {} : { gv_master_volume: before });
    const { setItem } = storage;
    let writtenVolume;
    storage.setItem = (key, value) => {
      if (key === "gv_best_Snake") throw new Error("quota exceeded");
      if (key === "gv_master_volume") writtenVolume ??= value;
      setItem(key, value);
    };
    const backup = backupWithVolume(55);
    backup.progress.bestScores.Snake = 5;
    assert.equal(applyProgressBackup(backup, storage, games).ok, false);
    assert.equal(writtenVolume, "55");
    assert.equal(storage.getItem("gv_master_volume"), before);
  }
});

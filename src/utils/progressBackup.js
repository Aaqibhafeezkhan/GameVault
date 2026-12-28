import { DEFAULT_VOLUME, normalizeVolume } from "./volume.js";

const BACKUP_SCHEMA = "gamevault.progress";
const BACKUP_VERSION = 1;
const HISTORY_LIMIT = 10;
const RECENT_LIMIT = 8;

function readJson(storage, key, fallback) {
  try {
    const value = storage.getItem(key);
    return value === null ? fallback : JSON.parse(value);
  } catch {
    return fallback;
  }
}

function readBoolean(storage, key, fallback) {
  const value = readJson(storage, key, fallback);
  return typeof value === "boolean" ? value : fallback;
}

function isValidRun(run) {
  return run && typeof run === "object"
    && Number.isFinite(run.score)
    && Number.isInteger(run.completedAt)
    && run.completedAt >= 0
    && Number.isFinite(new Date(run.completedAt).getTime());
}

export function createProgressBackup(storage, games) {
  const slugs = new Set(games.map(game => game.slug));
  const favoritesRaw = readJson(storage, "gv_favorite_games", []);
  const recentRaw = readJson(storage, "gv_recent_games", []);
  const favorites = Array.isArray(favoritesRaw)
    ? [...new Set(favoritesRaw.filter(slug => typeof slug === "string" && slugs.has(slug)))]
    : [];
  const recentSeen = new Set();
  const recentGames = Array.isArray(recentRaw)
    ? recentRaw.filter(item => {
      if (!item || typeof item.slug !== "string" || !slugs.has(item.slug) || recentSeen.has(item.slug)) return false;
      if (item.playedAt !== undefined && (!Number.isInteger(item.playedAt) || item.playedAt < 0)) return false;
      recentSeen.add(item.slug);
      return true;
    }).slice(0, RECENT_LIMIT).map(item => ({
      slug: item.slug,
      ...(Number.isInteger(item.playedAt) ? { playedAt: item.playedAt } : {}),
    }))
    : [];

  const bestScores = {};
  const runHistory = {};
  for (const game of games) {
    try {
      const rawBest = storage.getItem("gv_best_" + game.title);
      if (rawBest !== null) {
        const best = JSON.parse(rawBest);
        if (typeof best === "number" && Number.isFinite(best) && best > 0) bestScores[game.title] = best;
      }
    } catch { /* Ignore malformed stored scores in the backup. */ }
    const rawRuns = readJson(storage, "gv_history_" + game.title, []);
    if (Array.isArray(rawRuns)) {
      const runs = rawRuns.filter(isValidRun).sort((a, b) => b.completedAt - a.completedAt).slice(0, HISTORY_LIMIT);
      if (runs.length) runHistory[game.title] = runs;
    }
  }

  return JSON.stringify({
    schema: BACKUP_SCHEMA,
    version: BACKUP_VERSION,
    exportedAt: new Date().toISOString(),
    progress: { favorites, recentGames, bestScores, runHistory },
    preferences: {
      soundEnabled: readBoolean(storage, "gv_sound_enabled", true),
      pauseOnFocusLoss: readBoolean(storage, "gv_pause_on_focus_loss", true),
      highContrast: readBoolean(storage, "gv_high_contrast", false),
      masterVolume: normalizeVolume(readJson(storage, "gv_master_volume", DEFAULT_VOLUME)),
    },
  }, null, 2);
}

export function validateProgressBackup(input, games) {
  let backup = input;
  if (typeof input === "string") {
    try { backup = JSON.parse(input); }
    catch { return { ok: false, error: "The selected file is not valid JSON." }; }
  }
  if (!backup || typeof backup !== "object" || Array.isArray(backup)
    || backup.schema !== BACKUP_SCHEMA || backup.version !== BACKUP_VERSION) {
    return { ok: false, error: "This backup format or version is not supported." };
  }

  const progress = backup.progress;
  const preferences = backup.preferences;
  if (!progress || typeof progress !== "object" || Array.isArray(progress)
    || !preferences || typeof preferences !== "object" || Array.isArray(preferences)) {
    return { ok: false, error: "The backup is missing required progress or preference data." };
  }

  const allowedSlugs = new Set(games.map(game => game.slug));
  const allowedTitles = new Set(games.map(game => game.title));
  if (!Array.isArray(progress.favorites) || progress.favorites.length > allowedSlugs.size
    || progress.favorites.some(slug => typeof slug !== "string" || !allowedSlugs.has(slug))
    || new Set(progress.favorites).size !== progress.favorites.length) {
    return { ok: false, error: "The favorites list contains invalid game entries." };
  }
  if (!Array.isArray(progress.recentGames) || progress.recentGames.length > RECENT_LIMIT
    || progress.recentGames.some(item => !item || typeof item !== "object"
      || typeof item.slug !== "string" || !allowedSlugs.has(item.slug)
      || (item.playedAt !== undefined && (!Number.isInteger(item.playedAt) || item.playedAt < 0)))
    || new Set(progress.recentGames.map(item => item.slug)).size !== progress.recentGames.length) {
    return { ok: false, error: "The recently played list contains invalid entries." };
  }
  for (const field of ["bestScores", "runHistory"]) {
    const value = progress[field];
    if (!value || typeof value !== "object" || Array.isArray(value)
      || Object.keys(value).some(title => !allowedTitles.has(title))) {
      return { ok: false, error: "The saved game progress is malformed." };
    }
  }
  for (const [title, score] of Object.entries(progress.bestScores)) {
    if (!allowedTitles.has(title) || typeof score !== "number" || !Number.isFinite(score) || score < 0) {
      return { ok: false, error: "A saved best score is invalid." };
    }
  }
  for (const [title, runs] of Object.entries(progress.runHistory)) {
    if (!allowedTitles.has(title) || !Array.isArray(runs) || runs.length > HISTORY_LIMIT || runs.some(run => !isValidRun(run))) {
      return { ok: false, error: "A saved run history is invalid." };
    }
  }
  if (typeof preferences.soundEnabled !== "boolean"
    || typeof preferences.pauseOnFocusLoss !== "boolean"
    || (preferences.highContrast !== undefined && typeof preferences.highContrast !== "boolean")
    || (preferences.masterVolume !== undefined && !Number.isFinite(preferences.masterVolume))) {
    return { ok: false, error: "A saved preference is invalid." };
  }

  return {
    ok: true,
    value: {
      favorites: [...progress.favorites],
      recentGames: progress.recentGames.map(item => ({
        slug: item.slug,
        ...(item.playedAt !== undefined ? { playedAt: item.playedAt } : {}),
      })),
      bestScores: { ...progress.bestScores },
      runHistory: Object.fromEntries(Object.entries(progress.runHistory).map(([title, runs]) => [title, runs.map(run => ({ score: run.score, completedAt: run.completedAt }))])),
      soundEnabled: preferences.soundEnabled,
      pauseOnFocusLoss: preferences.pauseOnFocusLoss,
      highContrast: preferences.highContrast === true,
      // Older backups have no volume. Numbers outside 0 to 100 are moved into that range.
      masterVolume: normalizeVolume(preferences.masterVolume),
    },
  };
}

export function applyProgressBackup(input, storage, games) {
  const result = validateProgressBackup(input, games);
  if (!result.ok) return result;
  const value = result.value;
  const writes = new Map([
    ["gv_favorite_games", JSON.stringify(value.favorites)],
    ["gv_recent_games", JSON.stringify(value.recentGames)],
    ["gv_sound_enabled", JSON.stringify(value.soundEnabled)],
    ["gv_pause_on_focus_loss", JSON.stringify(value.pauseOnFocusLoss)],
    ["gv_high_contrast", JSON.stringify(value.highContrast)],
    ["gv_master_volume", JSON.stringify(value.masterVolume)],
  ]);
  for (const game of games) {
    writes.set("gv_best_" + game.title, value.bestScores[game.title] === undefined ? null : JSON.stringify(value.bestScores[game.title]));
    writes.set("gv_history_" + game.title, value.runHistory[game.title] === undefined ? null : JSON.stringify(value.runHistory[game.title]));
  }

  const previous = new Map();
  try {
    for (const key of writes.keys()) previous.set(key, storage.getItem(key));
    for (const [key, nextValue] of writes) {
      if (nextValue === null) storage.removeItem(key);
      else storage.setItem(key, nextValue);
    }
  } catch {
    for (const [key, oldValue] of previous) {
      try {
        if (oldValue === null) storage.removeItem(key);
        else storage.setItem(key, oldValue);
      } catch { /* Preserve the original failure result if rollback is blocked. */ }
    }
    return { ok: false, error: "Browser storage could not save the backup. Existing progress was restored where possible." };
  }
  return { ok: true };
}

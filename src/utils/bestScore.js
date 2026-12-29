const BEST_KEY_PREFIX = "gv_best_";

export function bestScoreKey(title) {
  return `${BEST_KEY_PREFIX}${title}`;
}

export function toSafeBest(value) {
  const num =
    typeof value === "string" && value.trim() !== "" ? Number(value) : value;
  return typeof num === "number" && Number.isFinite(num) && num >= 0 ? num : 0;
}

function readBest(store, key) {
  const raw = store.getItem(key);
  try {
    return raw === null ? 0 : toSafeBest(JSON.parse(raw));
  } catch {
    return 0;
  }
}

export function getStoredBest(title, storage) {
  try {
    return readBest(storage ?? window.localStorage, bestScoreKey(title));
  } catch {
    return 0;
  }
}

export function recordBestScore(title, score, storage) {
  const candidate = toSafeBest(score);
  try {
    const store = storage ?? window.localStorage;
    const key = bestScoreKey(title);
    const record = readBest(store, key);
    if (candidate <= record) return record;
    store.setItem(key, JSON.stringify(candidate));
  } catch {
    // Keep the in-memory score if storage is unavailable.
  }
  return candidate;
}

export function resetBestScore(title, storage) {
  try {
    const store = storage ?? window.localStorage;
    store.removeItem(bestScoreKey(title));
    return true;
  } catch {
    return false;
  }
}

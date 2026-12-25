const HISTORY_LIMIT = 10;

function readRuns(raw) {
  try {
    const runs = JSON.parse(raw);
    if (!Array.isArray(runs)) return [];
    return runs.filter((run) =>
      Number.isFinite(run?.score) &&
      Number.isInteger(run.completedAt) && run.completedAt >= 0 &&
      !Number.isNaN(new Date(run.completedAt).getTime()),
    );
  } catch {
    return [];
  }
}

// Newest first. Returns null when storage cannot be read.
export function getRecentRuns(title, storage) {
  try {
    const store = storage ?? window.localStorage;
    return readRuns(store.getItem(`gv_history_${title}`))
      .sort((a, b) => b.completedAt - a.completedAt)
      .slice(0, HISTORY_LIMIT);
  } catch {
    return null;
  }
}

export function clearRecentRuns(title, storage) {
  try {
    const store = storage ?? window.localStorage;
    store.removeItem(`gv_history_${title}`);
    return true;
  } catch {
    return false;
  }
}

export function recordCompletedRun(title, score, storage) {
  const run = { score: Number.isFinite(score) ? score : 0, completedAt: Date.now() };
  let history = [run];
  try {
    const store = storage ?? window.localStorage;
    const key = `gv_history_${title}`;
    history = [run, ...readRuns(store.getItem(key))].slice(0, HISTORY_LIMIT);
    store.setItem(key, JSON.stringify(history));
  } catch {
    // The result can still be shown when LocalStorage is blocked or full.
  }
  return history;
}

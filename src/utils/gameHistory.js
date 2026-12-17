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

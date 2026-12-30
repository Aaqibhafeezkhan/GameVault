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

function safeCsvText(value) {
  const text = String(value);
  return /^[\u0000-\u0020\uFEFF]*[=+\-@＝＋－＠]/u.test(text) ? "'" + text : text;
}

function csvField(value) {
  const text = String(value);
  return /[",\r\n]/.test(text) ? `"${text.replaceAll('"', '""')}"` : text;
}

// Local time, like the list on screen, in a form that spreadsheets read as a date.
function csvDateTime(completedAt) {
  const date = new Date(completedAt);
  const pad = (number, length = 2) => String(number).padStart(length, "0");
  const day = [pad(date.getFullYear(), 4), pad(date.getMonth() + 1), pad(date.getDate())].join("-");
  const time = [date.getHours(), date.getMinutes(), date.getSeconds()].map((part) => pad(part)).join(":");
  return `${day} ${time}`;
}

export function recentRunsToCsv(title, runs) {
  return [
    ["Game", "Score", "Completed (local time)"],
    ...runs.map(({ score, completedAt }) => [safeCsvText(title), score, csvDateTime(completedAt)]),
  ].map((row) => `${row.map(csvField).join(",")}\r\n`).join("");
}

// Returns false when there is nothing to export or the browser refuses the download.
export function downloadRecentRuns(title, runs) {
  if (!runs?.length) return false;
  try {
    const url = URL.createObjectURL(new Blob([recentRunsToCsv(title, runs)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = `${title.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "game"}-recent-runs.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    setTimeout(() => URL.revokeObjectURL(url), 0);
    return true;
  } catch {
    return false;
  }
}

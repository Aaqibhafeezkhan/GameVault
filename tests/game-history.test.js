import test from "node:test";
import assert from "node:assert/strict";
import { clearRecentRuns, downloadRecentRuns, getRecentRuns, recentRunsToCsv, recordCompletedRun } from "../src/utils/gameHistory.js";

function createStorage() {
  const entries = new Map();
  return {
    getItem: (key) => entries.get(key) ?? null,
    setItem: (key, value) => entries.set(key, value),
  };
}

test("completed runs persist per game and retain only the latest ten", (t) => {
  const storage = createStorage();
  let now = 1_800_000_000_000;
  t.mock.method(Date, "now", () => now++);

  const first = recordCompletedRun("Maze", 42, storage);
  assert.deepEqual(first, [{ score: 42, completedAt: 1_800_000_000_000 }]);
  for (let score = 0; score < 12; score++) recordCompletedRun("Snake", score, storage);
  const saved = JSON.parse(storage.getItem("gv_history_Snake"));
  assert.deepEqual(saved.map(({ score }) => score), [11, 10, 9, 8, 7, 6, 5, 4, 3, 2]);
  assert.equal(saved[0].completedAt, 1_800_000_000_012);
  const revisited = recordCompletedRun("Maze", -5, storage);
  assert.deepEqual(revisited.slice(1), first);
  assert.equal(revisited[0].score, -5);
});

test("malformed or unavailable history does not prevent a completed run", () => {
  const storage = createStorage();
  storage.setItem("gv_history_Maze", "{broken");
  assert.equal(recordCompletedRun("Maze", 6, storage).length, 1);
  storage.setItem("gv_history_Maze", JSON.stringify([
    null, { score: 5, completedAt: 1 }, { score: 5, completedAt: Number.MAX_SAFE_INTEGER },
  ]));
  assert.deepEqual(recordCompletedRun("Maze", 7, storage).map(({ score }) => score), [7, 5]);
  assert.equal(recordCompletedRun("Maze", 8, {
    getItem() { throw new Error("storage blocked"); },
  })[0].score, 8);
  assert.deepEqual(recordCompletedRun("Maze", 9, {
    getItem: storage.getItem,
    setItem() { throw new Error("quota exceeded"); },
  }).map(({ score }) => score), [9, 7, 5]);
});

test("recent runs are read newest first, valid only and capped at ten", () => {
  const storage = createStorage();
  assert.deepEqual(getRecentRuns("Maze", storage), []);
  storage.setItem("gv_history_Maze", "{broken");
  assert.deepEqual(getRecentRuns("Maze", storage), []);
  const runs = Array.from({ length: 11 }, (_, index) => ({ score: index, completedAt: index + 1 }));
  storage.setItem("gv_history_Maze", JSON.stringify([null, { score: "9", completedAt: 50 }, ...runs]));
  assert.deepEqual(getRecentRuns("Maze", storage).map(({ score }) => score), [10, 9, 8, 7, 6, 5, 4, 3, 2, 1]);
  assert.equal(getRecentRuns("Maze", { getItem() { throw new Error("storage blocked"); } }), null);
});

test("clearing removes one game's history and reports blocked storage", () => {
  const removed = [];
  assert.equal(clearRecentRuns("Maze", { removeItem: (key) => removed.push(key) }), true);
  assert.deepEqual(removed, ["gv_history_Maze"]);
  assert.equal(clearRecentRuns("Maze", { removeItem() { throw new Error("storage blocked"); } }), false);
});

test("runs are exported as CSV in the given order", () => {
  const runs = [
    { score: 80, completedAt: new Date(2026, 11, 5, 9, 4, 7).getTime() },
    { score: -1.5, completedAt: new Date(2026, 0, 31, 23, 59, 0).getTime() },
  ];
  assert.equal(
    recentRunsToCsv("Snake", runs),
    "Game,Score,Completed (local time)\r\nSnake,80,2026-12-05 09:04:07\r\nSnake,-1.5,2026-01-31 23:59:00\r\n",
  );
});

test("CSV export escapes commas, quotes, and line breaks", () => {
  const runs = [{ score: 1, completedAt: new Date(2026, 0, 1).getTime() }];
  const row = (title) => recentRunsToCsv(title, runs).slice("Game,Score,Completed (local time)\r\n".length);
  assert.equal(row("Rock, Paper"), '"Rock, Paper",1,2026-01-01 00:00:00\r\n');
  assert.equal(row('The "Maze"'), '"The ""Maze""",1,2026-01-01 00:00:00\r\n');
  assert.equal(row("Two\nLines"), '"Two\nLines",1,2026-01-01 00:00:00\r\n');
  assert.equal(row("Two\rLines"), '"Two\rLines",1,2026-01-01 00:00:00\r\n');
});


test("CSV export neutralizes spreadsheet formula prefixes in game titles", () => {
  const runs = [{ score: -1.5, completedAt: new Date(2026, 0, 1).getTime() }];
  const row = (title) => recentRunsToCsv(title, runs).slice("Game,Score,Completed (local time)\r\n".length);
  assert.equal(row("=1+1"), "'=1+1,-1.5,2026-01-01 00:00:00\r\n");
  assert.equal(row("+SUM"), "'+SUM,-1.5,2026-01-01 00:00:00\r\n");
  assert.equal(row("-CMD"), "'-CMD,-1.5,2026-01-01 00:00:00\r\n");
  assert.equal(row("@SUM"), "'@SUM,-1.5,2026-01-01 00:00:00\r\n");
  assert.equal(row(" \t=SUM"), "' \t=SUM,-1.5,2026-01-01 00:00:00\r\n");
  assert.equal(row("Snake"), "Snake,-1.5,2026-01-01 00:00:00\r\n");
});

test("empty or unavailable history is not downloaded", (t) => {
  const createUrl = t.mock.method(URL, "createObjectURL", () => "blob:test");
  assert.equal(downloadRecentRuns("Snake", []), false);
  assert.equal(downloadRecentRuns("Snake", null), false);
  assert.equal(createUrl.mock.callCount(), 0);
});

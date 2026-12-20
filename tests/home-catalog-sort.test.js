import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SORT_MODES, sortGames } from "../src/components/HomePage/catalogSort.js";

const games = [
  { title: "Zebra Puzzle", difficulty: "Hard", category: "Puzzle", description: "stripes" },
  { title: "apple match", difficulty: "Easy", category: "Puzzle", description: "fruit" },
  { title: "Minesweeper", difficulty: "Medium", category: "Strategy", description: "mines" },
  { title: "Banana Sort", difficulty: "Easy", category: "Puzzle", description: "fruit" },
  { title: "Chess", difficulty: "Hard", category: "Strategy", description: "board" },
];

test("default sort preserves the original catalog order without mutating it", () => {
  const result = sortGames(games, SORT_MODES.DEFAULT);
  assert.deepEqual(result.map((g) => g.title), games.map((g) => g.title));
});

test("title sort is ascending and case-insensitive, without mutating the input", () => {
  const before = games.map((g) => g.title);
  const result = sortGames(games, SORT_MODES.TITLE);
  assert.deepEqual(result.map((g) => g.title), [
    "apple match",
    "Banana Sort",
    "Chess",
    "Minesweeper",
    "Zebra Puzzle",
  ]);
  assert.deepEqual(games.map((g) => g.title), before);
});

test("difficulty sort uses Easy -> Medium -> Hard with a title tie-breaker", () => {
  const result = sortGames(games, SORT_MODES.DIFFICULTY);
  assert.deepEqual(
    result.map((g) => `${g.difficulty}:${g.title}`),
    [
      "Easy:apple match",
      "Easy:Banana Sort",
      "Medium:Minesweeper",
      "Hard:Chess",
      "Hard:Zebra Puzzle",
    ],
  );
});

test("sorting applies after search/category filtering", () => {
  const filtered = games.filter(
    (g) => g.category === "Puzzle" && g.description.includes("fruit"),
  );
  assert.deepEqual(
    sortGames(filtered, SORT_MODES.DIFFICULTY).map((g) => g.title),
    ["apple match", "Banana Sort"],
  );
  const puzzleOnly = games.filter((g) => g.category === "Puzzle");
  assert.deepEqual(
    sortGames(puzzleOnly, SORT_MODES.TITLE).map((g) => g.title),
    ["apple match", "Banana Sort", "Zebra Puzzle"],
  );
});

test("unknown difficulty values sort after Hard, still tie-broken by title", () => {
  const withUnknown = [
    { title: "Mystery", difficulty: "Extreme" },
    { title: "Alpha", difficulty: "Hard" },
  ];
  assert.deepEqual(
    sortGames(withUnknown, SORT_MODES.DIFFICULTY).map((g) => g.title),
    ["Alpha", "Mystery"],
  );
});

test("HomePage exposes a labeled sort control defaulting to the current order", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /useState\(SORT_MODES\.DEFAULT\)/);
  assert.match(source, /<SSortLabel htmlFor="game-sort">Sort games<\/SSortLabel>/);
  assert.match(source, /id="game-sort"/);
  assert.match(source, />Default order<\/option>/);
  assert.match(source, />Title \(A–Z\)<\/option>/);
  assert.match(source, />Difficulty \(Easy to Hard\)<\/option>/);
  // Sorting runs on the already-filtered list, and reset restores default.
  assert.match(source, /return sortGames\(matches, sortMode\);/);
  assert.match(source, /setSortMode\(SORT_MODES\.DEFAULT\)/);
});

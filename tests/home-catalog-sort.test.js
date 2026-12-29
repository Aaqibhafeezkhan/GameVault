import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SORT_MODES, sortGames } from "../src/components/HomePage/catalogSort.js";
import { filterGames } from "../src/components/HomePage/catalogFilter.js";
import { bestScoreKey } from "../src/utils/bestScore.js";

const games = [
  { slug: "zebra-puzzle", title: "Zebra Puzzle", difficulty: "Hard", category: "Puzzle", description: "stripes" },
  { slug: "apple-match", title: "apple match", difficulty: "Easy", category: "Puzzle", description: "fruit" },
  { slug: "minesweeper", title: "Minesweeper", difficulty: "Medium", category: "Strategy", description: "mines" },
  { slug: "banana-sort", title: "Banana Sort", difficulty: "Easy", category: "Puzzle", description: "fruit" },
  { slug: "chess", title: "Chess", difficulty: "Hard", category: "Strategy", description: "board" },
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

test("recently played sort puts newest games first and preserves catalog order for the rest", () => {
  const before = games.slice();
  const result = sortGames(games, SORT_MODES.RECENTLY_PLAYED, [
    "chess",
    "missing-game",
    "minesweeper",
    "chess",
  ]);

  assert.deepEqual(
    result.map((game) => game.title),
    ["Chess", "Minesweeper", "Zebra Puzzle", "apple match", "Banana Sort"],
  );
  assert.deepEqual(games, before);
});

test("recently played sort safely handles missing or malformed history", () => {
  assert.deepEqual(sortGames(games, SORT_MODES.RECENTLY_PLAYED).map((g) => g.title), games.map((g) => g.title));
  assert.deepEqual(sortGames(games, SORT_MODES.RECENTLY_PLAYED, null).map((g) => g.title), games.map((g) => g.title));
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
  assert.match(source, /useState\(initialUrlState\.sortMode\)/);
  assert.match(source, /<SSortLabel htmlFor="game-sort">Sort games<\/SSortLabel>/);
  assert.match(source, /id="game-sort"/);
  assert.match(source, />Default order<\/option>/);
  assert.match(source, />Title \(A–Z\)<\/option>/);
  assert.match(source, />Difficulty \(Easy to Hard\)<\/option>/);
  assert.match(source, />Recently played<\/option>/);
  assert.match(source, />Personal best<\/option>/);
  // Sorting runs on the already-filtered list, and reset restores default.
  assert.match(source, /const filtered = sortGames\(matches, sortMode, recentSlugs\);/);
  assert.match(source, /sortMode: SORT_MODES\.DEFAULT/);
});

test("recently added sorts newest first, breaking ties by title and putting unknown dates last", () => {
  const entries = [
    games[0],
    { ...games[1], addedAt: "2025-12-31" },
    { ...games[2], addedAt: "2026-01-01" },
    { ...games[3], addedAt: "2026-01-01" },
    { ...games[4], addedAt: "unknown" },
  ];
  const original = [...entries];
  assert.deepEqual(sortGames(entries, SORT_MODES.RECENTLY_ADDED),
    [entries[3], entries[2], entries[1], entries[4], entries[0]]);
  assert.deepEqual(entries, original);
  assert.deepEqual(sortGames([], SORT_MODES.RECENTLY_ADDED), []);
});

test("personal best puts higher scores first, keeps ties and unscored games stable, and reads once per game", () => {
  const entries = [
    games[0],
    games[1],
    games[2],
    games[3],
    games[4],
    { slug: "bad", title: "Bad Score" },
    { slug: "negative", title: "Negative Score" },
  ];
  const before = [...entries];
  const scores = new Map([
    [bestScoreKey("Zebra Puzzle"), "0"],
    [bestScoreKey("apple match"), "70"],
    [bestScoreKey("Minesweeper"), '"100"'],
    [bestScoreKey("Banana Sort"), "70"],
    [bestScoreKey("Bad Score"), "{not JSON"],
    [bestScoreKey("Negative Score"), "-2"],
  ]);
  const reads = [];
  const storage = { getItem(key) { reads.push(key); return scores.get(key) ?? null; } };

  assert.deepEqual(
    sortGames(entries, SORT_MODES.PERSONAL_BEST, [], storage),
    [entries[2], entries[1], entries[3], entries[0], entries[4], entries[5], entries[6]],
  );
  assert.deepEqual(entries, before);
  assert.deepEqual(reads, entries.map((game) => bestScoreKey(game.title)));
  assert.deepEqual(sortGames([], SORT_MODES.PERSONAL_BEST, [], storage), []);
});

test("personal best preserves input order when score storage is inaccessible", () => {
  const storage = { getItem() { throw new Error("storage blocked"); } };
  const output = sortGames(games, SORT_MODES.PERSONAL_BEST, [], storage);
  assert.deepEqual(output, games);
  assert.notEqual(output, games);
});

test("personal best orders only search, category, difficulty and Favorites matches", () => {
  const storage = { getItem(key) {
    return ({
      [bestScoreKey("Zebra Puzzle")]: "1000",
      [bestScoreKey("apple match")]: "4",
      [bestScoreKey("Banana Sort")]: "7",
      [bestScoreKey("Minesweeper")]: "2000",
    })[key] ?? null;
  } };
  const matches = filterGames(games, { search: "fruit", category: "Puzzle", difficulty: "Easy" });
  assert.deepEqual(sortGames(matches, SORT_MODES.PERSONAL_BEST, [], storage), [games[3], games[1]]);
  const favorites = filterGames(games, {
    search: "fruit", category: "Favorites", difficulty: "Easy", favoriteSlugs: ["apple-match"],
  });
  assert.deepEqual(sortGames(favorites, SORT_MODES.PERSONAL_BEST, [], storage), [games[1]]);
});

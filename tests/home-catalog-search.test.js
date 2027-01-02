import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { filterGames, getDifficulties } from "../src/components/HomePage/catalogFilter.js";
import { SORT_MODES, sortGames } from "../src/components/HomePage/catalogSort.js";

const catalog = [
  {
    slug: "minesweeper",
    title: "Minesweeper",
    description: "Clear hidden mines on a grid.",
    category: "Strategy",
    difficulty: "Medium",
  },
  {
    slug: "wordle",
    title: "Wordle",
    description: "Guess the five-letter word.",
    category: "Word",
    difficulty: "Easy",
  },
  {
    slug: "chess",
    title: "Chess",
    description: "Classic board tactics.",
    category: "Strategy",
    difficulty: "Hard",
  },
  {
    slug: "incomplete",
    title: "Mystery Box",
  },
];

test("search matches title, description, category, and difficulty case-insensitively", () => {
  assert.deepEqual(
    filterGames(catalog, { search: "wordle" }).map((g) => g.slug),
    ["wordle"],
  );
  assert.deepEqual(
    filterGames(catalog, { search: "tactics" }).map((g) => g.slug),
    ["chess"],
  );
  assert.deepEqual(
    filterGames(catalog, { search: "strategy" }).map((g) => g.slug),
    ["minesweeper", "chess"],
  );
  assert.deepEqual(
    filterGames(catalog, { search: "HARD" }).map((g) => g.slug),
    ["chess"],
  );
});

test("search handles missing metadata without throwing", () => {
  assert.deepEqual(
    filterGames(catalog, { search: "mystery" }).map((g) => g.slug),
    ["incomplete"],
  );
  assert.deepEqual(
    filterGames([{ slug: "blank" }], { search: "easy" }),
    [],
  );
  assert.deepEqual(
    filterGames([{ slug: "blank" }], { search: "" }).map((g) => g.slug),
    ["blank"],
  );
});

test("search preserves category filter, Favorites filter, and sorting", () => {
  const strategyMedium = filterGames(catalog, {
    search: "medium",
    category: "Strategy",
  });
  assert.deepEqual(
    strategyMedium.map((g) => g.slug),
    ["minesweeper"],
  );

  const favHard = filterGames(catalog, {
    search: "hard",
    category: "Favorites",
    favoriteSlugs: ["wordle", "chess"],
  });
  assert.deepEqual(
    favHard.map((g) => g.slug),
    ["chess"],
  );

  const sortedStrategy = sortGames(
    filterGames(catalog, { search: "strategy" }),
    SORT_MODES.TITLE,
  );
  assert.deepEqual(
    sortedStrategy.map((g) => g.slug),
    ["chess", "minesweeper"],
  );
});

test("difficulty options come from the catalog, easiest first", () => {
  assert.deepEqual(getDifficulties(catalog), ["All", "Easy", "Medium", "Hard"]);
  assert.deepEqual(getDifficulties([{ difficulty: "Hard" }, {}]), ["All", "Hard"]);
});

test("difficulty filters each level and combines with search, category, and Favorites", () => {
  const slugs = (options) => filterGames(catalog, options).map((g) => g.slug);
  assert.deepEqual(slugs({ difficulty: "Easy" }), ["wordle"]);
  assert.deepEqual(slugs({ difficulty: "Medium" }), ["minesweeper"]);
  assert.deepEqual(slugs({ difficulty: "Hard" }), ["chess"]);
  assert.equal(slugs({ difficulty: "All" }).length, catalog.length);
  assert.deepEqual(slugs({ difficulty: "Hard", category: "Strategy", search: "board" }), ["chess"]);
  assert.deepEqual(slugs({ difficulty: "Easy", category: "Strategy" }), []);
  assert.deepEqual(slugs({ difficulty: "Hard", search: "wordle" }), []);
  assert.deepEqual(
    slugs({ difficulty: "Easy", category: "Favorites", favoriteSlugs: ["wordle", "chess"] }),
    ["wordle"],
  );
});

test("HomePage delegates catalog filtering to filterGames", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /filterGames\(gamesData,\s*\{\s*search,\s*category,\s*difficulty,\s*favoriteSlugs,\s*recentActivity,\s*recentSlugs,\s*playerMode,?\s*\}\)/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  FAVORITES_STORAGE_KEY,
  isFavoriteGame,
  normalizeFavoriteSlugs,
  toggleFavoriteSlug,
} from "../src/utils/favorites.js";
import { filterGames } from "../src/components/HomePage/catalogFilter.js";

const catalog = [
  { slug: "snake", title: "Snake", category: "Arcade", difficulty: "Easy" },
  { slug: "wordle", title: "Wordle", category: "Word", difficulty: "Easy" },
  { slug: "tetris", title: "Tetris", category: "Puzzle", difficulty: "Medium" },
];

test("favorites persist as stable slugs and toggle on and off", () => {
  assert.equal(FAVORITES_STORAGE_KEY, "gv_favorite_games");
  let stored = toggleFavoriteSlug([], "snake", catalog);
  assert.deepEqual(stored, ["snake"]);
  stored = toggleFavoriteSlug(stored, "tetris", catalog);
  assert.deepEqual(stored, ["snake", "tetris"]);
  assert.equal(isFavoriteGame(stored, "snake", catalog), true);
  stored = toggleFavoriteSlug(stored, "snake", catalog);
  assert.deepEqual(stored, ["tetris"]);
  assert.equal(isFavoriteGame(stored, "snake", catalog), false);
});

test("invalid, duplicate, and removed-game favorites fall back safely", () => {
  assert.deepEqual(normalizeFavoriteSlugs(undefined, catalog), []);
  assert.deepEqual(normalizeFavoriteSlugs("snake", catalog), []);
  assert.deepEqual(
    normalizeFavoriteSlugs(["snake", "snake", 42, null, "", "renamed-game", "wordle"], catalog),
    ["snake", "wordle"],
  );
  // Toggling from corrupt data keeps only valid favorites plus the new one.
  assert.deepEqual(toggleFavoriteSlug("corrupt", "wordle", catalog), ["wordle"]);
  assert.deepEqual(toggleFavoriteSlug(["gone"], "wordle", catalog), ["wordle"]);
});

test("favorites filter survives catalog reordering", () => {
  const favoriteSlugs = normalizeFavoriteSlugs(["tetris", "snake"], catalog);
  const reordered = [catalog[2], catalog[0], catalog[1]];
  assert.deepEqual(
    filterGames(reordered, { category: "Favorites", favoriteSlugs }).map((game) => game.slug),
    ["tetris", "snake"],
  );
});

test("catalog and game page share the same favorite toggle", async () => {
  const [home, shell, app] = await Promise.all([
    readFile(new URL("../src/components/HomePage/HomePage.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/components/GameShell/GameShell.jsx", import.meta.url), "utf8"),
    readFile(new URL("../src/App.jsx", import.meta.url), "utf8"),
  ]);
  assert.match(home, /normalizeFavoriteSlugs\(favorites, gamesData\)/);
  assert.match(home, /toggleFavoriteSlug\(previous, game\.slug, gamesData\)/);
  assert.match(shell, /useLocalStorage\(FAVORITES_STORAGE_KEY, \[\]\)/);
  assert.match(shell, /aria-pressed=\{isFavorite\}/);
  assert.match(shell, /toggleFavoriteSlug\(previous, slug, gamesData\)/);
  assert.match(app, /<GameShell title=\{game\.title\} slug=\{game\.slug\}/);
});

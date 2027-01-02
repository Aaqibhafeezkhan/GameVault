import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { filterGames, RECENT_ACTIVITY_FILTERS } from "../src/components/HomePage/catalogFilter.js";
import { parseCatalogUrlState, serializeCatalogUrlState } from "../src/components/HomePage/catalogUrlState.js";
import { SORT_MODES, sortGames } from "../src/components/HomePage/catalogSort.js";

const catalog = [
  { slug: "minesweeper", title: "Minesweeper", description: "Clear mines.", category: "Strategy", difficulty: "Medium" },
  { slug: "wordle", title: "Wordle", description: "Guess the word.", category: "Word", difficulty: "Easy" },
  { slug: "chess", title: "Chess", description: "Board tactics.", category: "Strategy", difficulty: "Hard" },
];
const slugs = (options) => filterGames(catalog, options).map((game) => game.slug);

test("recent activity defaults to all games and handles duplicate or malformed recent entries", () => {
  assert.deepEqual(slugs({}), ["minesweeper", "wordle", "chess"]);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.IN_RECENT, recentSlugs: ["chess", "chess", "stale", null, 42, ""] }), ["chess"]);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.IN_RECENT, recentSlugs: [] }), []);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.NOT_IN_RECENT, recentSlugs: ["wordle", "wordle", "stale"] }), ["minesweeper", "chess"]);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.NOT_IN_RECENT, recentSlugs: [] }), ["minesweeper", "wordle", "chess"]);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.IN_RECENT, recentSlugs: "chess" }), []);
});

test("recent activity composes with search, category, difficulty, Favorites, and sort", () => {
  const recentSlugs = ["chess", "minesweeper"];
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs, category: "Strategy", difficulty: "Hard" }), ["chess"]);
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs, search: "mines" }), ["minesweeper"]);
  assert.deepEqual(slugs({ recentActivity: "not-in-recent", recentSlugs, category: "Favorites", favoriteSlugs: ["wordle", "chess"] }), ["wordle"]);
  const sorted = sortGames(filterGames(catalog, { recentActivity: "in-recent", recentSlugs }), SORT_MODES.TITLE);
  assert.deepEqual(sorted.map((game) => game.slug), ["chess", "minesweeper"]);
});

test("recent activity round-trips through shareable URL state and rejects invalid values", () => {
  const categories = ["All", "Favorites", "Strategy", "Word"];
  const difficulties = ["All", "Easy", "Medium", "Hard"];
  for (const recentActivity of ["in-recent", "not-in-recent"]) {
    const params = serializeCatalogUrlState(
      { search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity },
      categories, undefined, difficulties,
    );
    assert.equal(params.toString(), "recent=" + recentActivity);
    assert.equal(parseCatalogUrlState(params, categories, difficulties).recentActivity, recentActivity);
  }
  assert.equal(serializeCatalogUrlState({ recentActivity: "all" }, categories).toString(), "");
  assert.equal(serializeCatalogUrlState({ recentActivity: "sideways" }, categories).toString(), "");
  assert.equal(parseCatalogUrlState("?recent=sideways", categories, difficulties).recentActivity, "all");
  assert.equal(parseCatalogUrlState("?recent=IN-RECENT", categories, difficulties).recentActivity, "in-recent");
});

test("HomePage passes recent activity to filtering and exposes a resettable control", async () => {
  const source = await readFile(new URL("../src/components/HomePage/HomePage.jsx", import.meta.url), "utf8");
  assert.match(source, /filterGames\(gamesData,\s*\{\s*search,\s*category,\s*difficulty,\s*favoriteSlugs,\s*recentActivity,\s*recentSlugs,\s*playerMode,?\s*\}\)/);
  assert.match(source, /id="game-recent-activity"/);
  assert.match(source, /setRecentActivity\(urlState\.recentActivity\)/);
  assert.match(source, /recentActivity: RECENT_ACTIVITY_FILTERS\.ALL/);
});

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
const slugs = (options) => filterGames(catalog, options).map((g) => g.slug);

test("recent activity defaults to all games and preserves the catalog", () => {
  assert.deepEqual(slugs({}), ["minesweeper", "wordle", "chess"]);
  assert.deepEqual(slugs({ recentActivity: RECENT_ACTIVITY_FILTERS.ALL, recentSlugs: ["chess"] }),
    ["minesweeper", "wordle", "chess"]);
});

test("in-recent keeps only catalog entries in the recent list, without duplicates", () => {
  assert.deepEqual(
    slugs({ recentActivity: "in-recent", recentSlugs: ["chess", "chess", "stale-game", null, 42, ""] }),
    ["chess"],
  );
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs: [] }), []);
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs: "chess" }), []);
  assert.deepEqual(slugs({ recentActivity: "in-recent" }), []);
});

test("not-in-recent keeps catalog entries absent from the recent list", () => {
  assert.deepEqual(
    slugs({ recentActivity: "not-in-recent", recentSlugs: ["wordle", "wordle", "stale-game", undefined] }),
    ["minesweeper", "chess"],
  );
  assert.deepEqual(slugs({ recentActivity: "not-in-recent", recentSlugs: [] }),
    ["minesweeper", "wordle", "chess"]);
});

test("recent activity combines with search, category, difficulty, Favorites, and sort", () => {
  const recentSlugs = ["chess", "minesweeper"];
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs, category: "Strategy", difficulty: "Hard" }), ["chess"]);
  assert.deepEqual(slugs({ recentActivity: "in-recent", recentSlugs, search: "mines" }), ["minesweeper"]);
  assert.deepEqual(slugs({ recentActivity: "not-in-recent", recentSlugs, category: "Favorites", favoriteSlugs: ["wordle", "chess"] }), ["wordle"]);
  const sorted = sortGames(filterGames(catalog, { recentActivity: "in-recent", recentSlugs }), SORT_MODES.TITLE);
  assert.deepEqual(sorted.map((g) => g.slug), ["chess", "minesweeper"]);
});

test("recent activity round-trips through shareable URL state", () => {
  const categories = ["All", "Favorites", "Strategy", "Word"];
  const difficulties = ["All", "Easy", "Medium", "Hard"];
  for (const recentActivity of ["in-recent", "not-in-recent"]) {
    const params = serializeCatalogUrlState(
      { search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity },
      categories, undefined, difficulties,
    );
    assert.equal(params.toString(), `recent=${recentActivity}`);
    assert.equal(parseCatalogUrlState(params, categories, difficulties).recentActivity, recentActivity);
  }
  // Default and invalid values stay out of the URL and fall back to all games.
  assert.equal(serializeCatalogUrlState({ recentActivity: "all" }, categories).toString(), "");
  assert.equal(serializeCatalogUrlState({ recentActivity: "sideways" }, categories).toString(), "");
  assert.equal(parseCatalogUrlState("?recent=sideways", categories, difficulties).recentActivity, "all");
  assert.equal(parseCatalogUrlState("?recent=IN-RECENT", categories, difficulties).recentActivity, "in-recent");
});

test("HomePage exposes the Recent activity filter and resets it with other filters", async () => {
  const source = await readFile(new URL("../src/components/HomePage/HomePage.jsx", import.meta.url), "utf8");
  assert.match(source, /Recent activity/);
  assert.match(source, /In recent games/);
  assert.match(source, /Not in recent games/);
  assert.match(source, /updateCatalogState\(\{ recentActivity: e\.target\.value \}\)/);
  assert.match(source, /recentActivity: RECENT_ACTIVITY_FILTERS\.ALL \}\)/);
  assert.match(source, /setRecentActivity\(urlState\.recentActivity\)/);
});

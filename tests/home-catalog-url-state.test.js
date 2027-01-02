import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { SORT_MODES } from "../src/components/HomePage/catalogSort.js";
import {
  DEFAULT_CATALOG_URL_STATE,
  parseCatalogUrlState,
  serializeCatalogUrlState,
} from "../src/components/HomePage/catalogUrlState.js";

const CATEGORIES = [
  "All",
  "Favorites",
  "Arcade",
  "Puzzle",
  "Card",
  "Word",
  "Reflex",
  "Strategy",
];
const DIFFICULTIES = ["All", "Easy", "Medium", "Hard"];

test("parsing restores search, category, and sort mode from the URL", () => {
  assert.deepEqual(
    parseCatalogUrlState("?search=chess&category=Strategy&difficulty=Hard&sort=title", CATEGORIES, DIFFICULTIES),
    { search: "chess", category: "Strategy", difficulty: "Hard", sortMode: SORT_MODES.TITLE, recentActivity: "all", playerMode: "all" },
  );
  assert.deepEqual(
    parseCatalogUrlState(
      new URLSearchParams("search=word+games&category=puzzle&difficulty=medium&sort=difficulty"),
      CATEGORIES,
      DIFFICULTIES,
    ),
    { search: "word games", category: "Puzzle", difficulty: "Medium", sortMode: SORT_MODES.DIFFICULTY, recentActivity: "all", playerMode: "all" },
  );
});

test("parsing an empty or missing query returns the catalog defaults", () => {
  assert.deepEqual(parseCatalogUrlState("", CATEGORIES, DIFFICULTIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState("?", CATEGORIES, DIFFICULTIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState(undefined, CATEGORIES, DIFFICULTIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState(null, CATEGORIES, DIFFICULTIES), DEFAULT_CATALOG_URL_STATE);
});

test("invalid category and sort values are ignored safely", () => {
  assert.deepEqual(
    parseCatalogUrlState("?search=chess&category=Nope&difficulty=expert&sort=sideways", CATEGORIES, DIFFICULTIES),
    { search: "chess", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity: "all", playerMode: "all" },
  );
  assert.deepEqual(
    parseCatalogUrlState("?category=&difficulty=&sort=", CATEGORIES, DIFFICULTIES),
    DEFAULT_CATALOG_URL_STATE,
  );
});

test("serializing omits default and empty parameters", () => {
  assert.equal(
    serializeCatalogUrlState(DEFAULT_CATALOG_URL_STATE, CATEGORIES, undefined, DIFFICULTIES).toString(),
    "",
  );
  assert.equal(
    serializeCatalogUrlState(
      { search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT },
      CATEGORIES,
      undefined,
      DIFFICULTIES,
    ).toString(),
    "",
  );
  assert.equal(
    serializeCatalogUrlState(
      { search: "chess", category: "All", sortMode: SORT_MODES.DEFAULT },
      CATEGORIES,
    ).toString(),
    "search=chess",
  );
});

test("serializing round-trips through parsing", () => {
  const state = {
    search: "word games & more",
    category: "Word",
    difficulty: "Medium",
    sortMode: SORT_MODES.RECENTLY_ADDED,
    recentActivity: "in-recent",
    playerMode: "local-multiplayer",
  };
  const params = serializeCatalogUrlState(state, CATEGORIES, undefined, DIFFICULTIES);
  assert.deepEqual(parseCatalogUrlState(params, CATEGORIES, DIFFICULTIES), state);
  assert.deepEqual(parseCatalogUrlState(`?${params.toString()}`, CATEGORIES, DIFFICULTIES), state);
});

test("serializing preserves unrelated parameters and drops invalid values", () => {
  const params = serializeCatalogUrlState(
    { search: "chess", category: "NotACategory", difficulty: "Expert", sortMode: "sideways" },
    CATEGORIES,
    new URLSearchParams("utm_source=share&category=Puzzle&difficulty=Easy&sort=title"),
    DIFFICULTIES,
  );
  assert.equal(params.get("utm_source"), "share");
  assert.equal(params.get("search"), "chess");
  assert.equal(params.get("category"), null);
  assert.equal(params.get("difficulty"), null);
  assert.equal(params.get("sort"), null);
});

test("only view state is serialized, never favorites or recent data", () => {
  const params = serializeCatalogUrlState(
    {
      search: "",
      category: "Favorites",
      difficulty: "Medium",
      sortMode: SORT_MODES.RECENTLY_PLAYED,
      recentActivity: "not-in-recent",
      favoriteSlugs: ["chess"],
      recentSlugs: ["wordle"],
    },
    CATEGORIES,
    undefined,
    DIFFICULTIES,
  );
  assert.deepEqual([...params.keys()].sort(), ["category", "difficulty", "recent", "sort"]);
  assert.equal(params.toString().includes("chess"), false);
  assert.equal(params.toString().includes("wordle"), false);
});

test("HomePage restores catalog state from the URL and syncs changes back", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /useSearchParams/);
  assert.match(source, /import\s*{\s*parseCatalogUrlState,\s*serializeCatalogUrlState\s*}\s*from\s*["\']\.\/catalogUrlState\.js["\']/);
  assert.match(source, /const lastWrittenParamsRef = useRef\(searchParams\.toString\(\)\)/);
  assert.match(source, /parseCatalogUrlState\(searchParams, CATEGORIES, DIFFICULTIES\)/);
  assert.match(source, /serializeCatalogUrlState\(nextState, CATEGORIES, searchParams, DIFFICULTIES\)/);
  assert.match(source, /useState\(initialUrlState\.category\)/);
  assert.match(source, /useState\(initialUrlState\.difficulty\)/);
  assert.match(source, /useState\(initialUrlState\.sortMode\)/);
  // Search typing replaces the current entry; category/sort push a new one,
  // so Back/Forward restores the previous catalog view.
  assert.match(source, /updateCatalogState\(\{ search: value \}, \{ replace: true \}\)/);
  assert.match(source, /updateCatalogState\(\{ category: cat \}\)/);
  assert.match(source, /updateCatalogState\(\{ difficulty: e\.target\.value \}\)/);
  assert.match(source, /updateCatalogState\(\{ sortMode: e\.target\.value \}\)/);
  assert.match(source, /setDifficulty\(urlState\.difficulty\)/);
});

test("personal best sort round-trips through the shareable URL without saving scores", () => {
  const state = { search: "fruit", category: "Favorites", difficulty: "Easy", sortMode: "personal-best", recentActivity: "all", playerMode: "all" };
  const params = serializeCatalogUrlState(state, CATEGORIES, undefined, DIFFICULTIES);
  assert.equal(params.get("sort"), "personal-best");
  assert.deepEqual(parseCatalogUrlState(params, CATEGORIES, DIFFICULTIES), state);
  assert.deepEqual([...params.keys()].sort(), ["category", "difficulty", "search", "sort"]);
});

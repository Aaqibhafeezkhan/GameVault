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

test("parsing restores search, category, and sort mode from the URL", () => {
  assert.deepEqual(
    parseCatalogUrlState("?search=chess&category=Strategy&sort=title", CATEGORIES),
    { search: "chess", category: "Strategy", sortMode: SORT_MODES.TITLE },
  );
  assert.deepEqual(
    parseCatalogUrlState(
      new URLSearchParams("search=word+games&category=puzzle&sort=difficulty"),
      CATEGORIES,
    ),
    { search: "word games", category: "Puzzle", sortMode: SORT_MODES.DIFFICULTY },
  );
});

test("parsing an empty or missing query returns the catalog defaults", () => {
  assert.deepEqual(parseCatalogUrlState("", CATEGORIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState("?", CATEGORIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState(undefined, CATEGORIES), DEFAULT_CATALOG_URL_STATE);
  assert.deepEqual(parseCatalogUrlState(null, CATEGORIES), DEFAULT_CATALOG_URL_STATE);
});

test("invalid category and sort values are ignored safely", () => {
  assert.deepEqual(
    parseCatalogUrlState("?search=chess&category=Nope&sort=sideways", CATEGORIES),
    { search: "chess", category: "All", sortMode: SORT_MODES.DEFAULT },
  );
  assert.deepEqual(
    parseCatalogUrlState("?category=&sort=", CATEGORIES),
    DEFAULT_CATALOG_URL_STATE,
  );
});

test("serializing omits default and empty parameters", () => {
  assert.equal(
    serializeCatalogUrlState(DEFAULT_CATALOG_URL_STATE, CATEGORIES).toString(),
    "",
  );
  assert.equal(
    serializeCatalogUrlState(
      { search: "", category: "All", sortMode: SORT_MODES.DEFAULT },
      CATEGORIES,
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
    sortMode: SORT_MODES.RECENTLY_ADDED,
  };
  const params = serializeCatalogUrlState(state, CATEGORIES);
  assert.deepEqual(parseCatalogUrlState(params, CATEGORIES), state);
  assert.deepEqual(parseCatalogUrlState(`?${params.toString()}`, CATEGORIES), state);
});

test("serializing preserves unrelated parameters and drops invalid values", () => {
  const params = serializeCatalogUrlState(
    { search: "chess", category: "NotACategory", sortMode: "sideways" },
    CATEGORIES,
    new URLSearchParams("utm_source=share&category=Puzzle&sort=title"),
  );
  assert.equal(params.get("utm_source"), "share");
  assert.equal(params.get("search"), "chess");
  assert.equal(params.get("category"), null);
  assert.equal(params.get("sort"), null);
});

test("only view state is serialized, never favorites or recent data", () => {
  const params = serializeCatalogUrlState(
    {
      search: "",
      category: "Favorites",
      sortMode: SORT_MODES.RECENTLY_PLAYED,
      favoriteSlugs: ["chess"],
      recentSlugs: ["wordle"],
    },
    CATEGORIES,
  );
  assert.deepEqual([...params.keys()].sort(), ["category", "sort"]);
  assert.equal(params.toString().includes("chess"), false);
  assert.equal(params.toString().includes("wordle"), false);
});

test("HomePage restores catalog state from the URL and syncs changes back", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /useSearchParams/);
  assert.match(source, /parseCatalogUrlState\(searchParams, CATEGORIES\)/);
  assert.match(source, /serializeCatalogUrlState\(nextState, CATEGORIES, searchParams\)/);
  // Search typing replaces the current entry; category/sort push a new one,
  // so Back/Forward restores the previous catalog view.
  assert.match(source, /updateCatalogState\(\{ search: value \}, \{ replace: true \}\)/);
  assert.match(source, /updateCatalogState\(\{ category: cat \}\)/);
  assert.match(source, /updateCatalogState\(\{ sortMode: e\.target\.value \}\)/);
});

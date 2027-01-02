import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { filterGames, getPlayerModes, PLAYER_MODES } from "../src/components/HomePage/catalogFilter.js";
import { parseCatalogUrlState, serializeCatalogUrlState } from "../src/components/HomePage/catalogUrlState.js";
import { SORT_MODES } from "../src/components/HomePage/catalogSort.js";
import { gamesData } from "../src/data/gamesData.js";

const catalog = [
  { slug: "snake", title: "Snake", description: "Eat food.", category: "Arcade", difficulty: "Easy", playerModes: ["solo"] },
  { slug: "tic-tac-toe", title: "Tic-Tac-Toe", description: "Three in a row.", category: "Strategy", difficulty: "Easy", playerModes: ["solo", "local-multiplayer"] },
  { slug: "mystery", title: "Mystery", description: "No metadata yet.", category: "Puzzle", difficulty: "Hard" },
  { slug: "broken", title: "Broken", description: "Invalid metadata.", category: "Puzzle", difficulty: "Hard", playerModes: ["online", 42] },
];
const slugs = (options) => filterGames(catalog, options).map((game) => game.slug);

test("every catalog game declares explicit, valid player modes", () => {
  for (const game of gamesData) {
    assert.ok(getPlayerModes(game), `${game.slug} is missing playerModes`);
    assert.deepEqual(
      game.playerModes.filter((mode) => ![PLAYER_MODES.SOLO, PLAYER_MODES.LOCAL_MULTIPLAYER].includes(mode)),
      [],
      `${game.slug} declares an unknown player mode`,
    );
  }
  const multiplayer = gamesData
    .filter((game) => game.playerModes.includes(PLAYER_MODES.LOCAL_MULTIPLAYER))
    .map((game) => game.slug);
  assert.deepEqual(multiplayer, ["tic-tac-toe", "connect4"]);
});

test("player mode defaults to all games and filters solo vs local multiplayer", () => {
  assert.deepEqual(slugs({}), ["snake", "tic-tac-toe", "mystery", "broken"]);
  assert.deepEqual(slugs({ playerMode: PLAYER_MODES.ALL }), ["snake", "tic-tac-toe", "mystery", "broken"]);
  assert.deepEqual(slugs({ playerMode: PLAYER_MODES.SOLO }), ["snake", "tic-tac-toe", "mystery", "broken"]);
  assert.deepEqual(slugs({ playerMode: PLAYER_MODES.LOCAL_MULTIPLAYER }), ["tic-tac-toe", "mystery", "broken"]);
  assert.deepEqual(slugs({ playerMode: "online" }), ["snake", "tic-tac-toe", "mystery", "broken"]);
});

test("unknown player-mode metadata stays visible under every filter", () => {
  assert.equal(getPlayerModes({}), null);
  assert.equal(getPlayerModes({ playerModes: "solo" }), null);
  assert.equal(getPlayerModes({ playerModes: [] }), null);
  assert.equal(getPlayerModes(null), null);
  assert.deepEqual(getPlayerModes({ playerModes: ["solo", "online"] }), ["solo"]);
});

test("player mode composes with search, category, difficulty, and recent filters", () => {
  assert.deepEqual(
    slugs({ playerMode: "local-multiplayer", category: "Strategy", difficulty: "Easy" }),
    ["tic-tac-toe"],
  );
  assert.deepEqual(slugs({ playerMode: "local-multiplayer", search: "snake" }), []);
  assert.deepEqual(
    slugs({ playerMode: "solo", recentActivity: "in-recent", recentSlugs: ["snake"] }),
    ["snake"],
  );
});

test("player mode round-trips through shareable URL state and rejects invalid values", () => {
  const categories = ["All", "Arcade", "Strategy"];
  const difficulties = ["All", "Easy", "Hard"];
  for (const playerMode of ["solo", "local-multiplayer"]) {
    const params = serializeCatalogUrlState(
      { search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity: "all", playerMode },
      categories, undefined, difficulties,
    );
    assert.equal(params.get("players"), playerMode);
    assert.equal(parseCatalogUrlState(params, categories, difficulties).playerMode, playerMode);
  }
  assert.equal(parseCatalogUrlState("?players=LOCAL-MULTIPLAYER", categories, difficulties).playerMode, "local-multiplayer");
  assert.equal(parseCatalogUrlState("?players=online", categories, difficulties).playerMode, "all");
  const defaults = serializeCatalogUrlState(
    { search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity: "all", playerMode: "all" },
    categories, undefined, difficulties,
  );
  assert.equal(defaults.toString(), "");
});

test("the catalog renders a labelled player-mode filter wired to the URL state", async () => {
  const homePage = await readFile(new URL("../src/components/HomePage/HomePage.jsx", import.meta.url), "utf8");
  assert.match(homePage, /htmlFor="game-player-mode"/);
  assert.match(homePage, /id="game-player-mode"/);
  assert.match(homePage, /PLAYER_MODES\.LOCAL_MULTIPLAYER/);
  assert.match(homePage, /playerMode !== PLAYER_MODES\.ALL/);
});

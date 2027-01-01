import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  CONTINUE_PLAYING_LIMIT,
  dismissContinuePlayingGame,
  getContinuePlayingGames,
} from "../src/components/HomePage/continuePlaying.js";

const catalog = [
  { slug: "snake", title: "Snake" },
  { slug: "wordle", title: "Wordle" },
  { slug: "tetris", title: "Tetris" },
  { slug: "chess", title: "Chess" },
];
const slugs = (stored, limit) =>
  getContinuePlayingGames(catalog, stored, limit).map((game) => game.slug);

test("continue playing lists recently played games most-recent-first without duplicates", () => {
  assert.deepEqual(
    slugs([
      { slug: "snake", playedAt: 100 },
      { slug: "wordle", playedAt: 300 },
      { slug: "tetris", playedAt: 200 },
      { slug: "snake", playedAt: 400 },
    ]),
    ["snake", "wordle", "tetris"],
  );
  // Catalog metadata is used, not whatever was stored alongside the slug.
  const [game] = getContinuePlayingGames(catalog, [{ slug: "snake", title: "Forged", playedAt: 1 }]);
  assert.equal(game.title, "Snake");
});

test("continue playing is empty for new visitors and corrupt stored data", () => {
  assert.deepEqual(slugs([]), []);
  assert.deepEqual(slugs(undefined), []);
  assert.deepEqual(slugs("snake"), []);
  assert.deepEqual(slugs({ slug: "snake" }), []);
  assert.deepEqual(
    slugs([null, 42, {}, { slug: 7 }, { slug: "not-a-game", playedAt: 9 }, { slug: "chess", playedAt: "soon" }]),
    ["chess"],
  );
});

test("continue playing keeps stored order when timestamps are missing and caps the shelf", () => {
  assert.deepEqual(slugs([{ slug: "wordle" }, { slug: "snake" }]), ["wordle", "snake"]);
  const many = Array.from({ length: 20 }, (_, i) => ({ slug: catalog[i % catalog.length].slug, playedAt: i }));
  assert.equal(getContinuePlayingGames(catalog, many).length, Math.min(CONTINUE_PLAYING_LIMIT, catalog.length));
  assert.deepEqual(slugs(many, 2), ["chess", "tetris"]);
});

test("dismissing removes only that game from the stored list", () => {
  const stored = [
    { slug: "snake", playedAt: 300 },
    { slug: "wordle", playedAt: 200 },
    { slug: "snake", playedAt: 100 },
    null,
  ];
  assert.deepEqual(dismissContinuePlayingGame(stored, "snake"), [
    { slug: "wordle", playedAt: 200 },
    null,
  ]);
  assert.deepEqual(dismissContinuePlayingGame("corrupt", "snake"), []);
  assert.deepEqual(dismissContinuePlayingGame(stored, "tetris"), stored);
});

test("HomePage renders the shelf with an empty state and per-game dismiss", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /aria-label="Continue playing"/);
  assert.match(source, />Continue playing<\/SRecentHeading>/);
  assert.match(source, /Games you play will appear here/);
  assert.match(source, /Dismiss ' \+ game\.title \+ ' from Continue playing'/);
  assert.match(source, /dismissContinuePlayingGame\(previous, game\.slug\)/);
});

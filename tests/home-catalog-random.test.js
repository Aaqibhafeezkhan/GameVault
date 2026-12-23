import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { pickRandomGame } from "../src/components/HomePage/catalogRandom.js";

const games = [
  { title: "Chess", slug: "chess", category: "Strategy" },
  { title: "Minesweeper", slug: "minesweeper", category: "Strategy" },
  { title: "Wordle", slug: "wordle", category: "Word" },
  { title: "Tetris", slug: "tetris", category: "Arcade" },
];

test("selection is deterministic with an injected random source", () => {
  assert.equal(pickRandomGame(games, () => 0).slug, "chess");
  assert.equal(pickRandomGame(games, () => 0.5).slug, "wordle");
  assert.equal(pickRandomGame(games, () => 0.999).slug, "tetris");
});

test("empty or invalid input returns null instead of a game", () => {
  assert.equal(pickRandomGame([], () => 0), null);
  assert.equal(pickRandomGame(undefined, () => 0), null);
  assert.equal(pickRandomGame(null, () => 0), null);
  assert.equal(pickRandomGame("chess", () => 0), null);
});

test("selection only comes from the passed (filtered) subset", () => {
  const filtered = games.filter((g) => g.category === "Strategy");
  for (const value of [0, 0.25, 0.5, 0.75, 0.999]) {
    const picked = pickRandomGame(filtered, () => value);
    assert.ok(filtered.includes(picked));
    assert.equal(picked.category, "Strategy");
  }
});

test("HomePage Surprise me picks from filtered results and handles empty state", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /import \{ pickRandomGame \} from "\.\/catalogRandom";/);
  assert.match(source, /const game = pickRandomGame\(filtered\);/);
  assert.match(source, /navigate\("\/game\/" \+ game\.slug\)/);
  assert.match(source, /🎲 Surprise me/);
  assert.match(source, /disabled=\{filtered\.length === 0\}/);
});

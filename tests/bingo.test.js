import assert from "node:assert/strict";
import test from "node:test";
import { createDrawBag } from "../src/games/Bingo/drawBag.js";

const numbers = Array.from({ length: 75 }, (_, i) => i + 1);

test("each Bingo bag contains every number from 1 to 75 exactly once", (t) => {
  t.mock.method(Math, "random", () => 0.5);
  const bag = createDrawBag();
  assert.deepEqual([...bag].sort((a, b) => a - b), numbers);
  bag.shift();
  assert.equal(createDrawBag().length, 75);
});

test("the shuffle can select either end of the remaining range", (t) => {
  let sample = 0;
  t.mock.method(Math, "random", () => sample);
  // Swapping each position with the first moves 1 to the end.
  assert.deepEqual(createDrawBag(), [...numbers.slice(1), 1]);
  // Selecting the last remaining index leaves every position in place.
  sample = 1 - Number.EPSILON;
  assert.deepEqual(createDrawBag(), numbers);
});

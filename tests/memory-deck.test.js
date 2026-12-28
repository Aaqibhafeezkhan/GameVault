import assert from "node:assert/strict";
import test from "node:test";
import { buildDeck } from "../src/games/MemoryGame/deck.js";

const ids = (deck) => deck.map((card) => card.id);
const orderedIds = (size) =>
  Array.from({ length: size * size }, (_, index) => index);

test("Memory deck shuffle can select both ends of the remaining range", () => {
  let calls = 0;
  const first = buildDeck(4, () => {
    calls++;
    return 0;
  });
  const expected = orderedIds(4);
  assert.equal(calls, expected.length - 1);
  assert.deepEqual(ids(first), [...expected.slice(1), 0]);

  calls = 0;
  const last = buildDeck(4, () => {
    calls++;
    return 1 - Number.EPSILON;
  });
  assert.equal(calls, expected.length - 1);
  assert.deepEqual(ids(last), expected);
});

test("Each sequence of swap choices generates a different four-card order", () => {
  const orders = new Set();
  for (let a = 0; a < 4; a++) {
    for (let b = 0; b < 3; b++) {
      for (let c = 0; c < 2; c++) {
        const samples = [(a + 0.5) / 4, (b + 0.5) / 3, (c + 0.5) / 2];
        let index = 0;
        const deck = buildDeck(2, () => {
          assert.ok(index < samples.length);
          return samples[index++];
        });
        assert.equal(index, samples.length);
        orders.add(ids(deck).join(","));
      }
    }
  }
  assert.equal(orders.size, 24);
});

test("Memory deck keeps every original card once on each difficulty", () => {
  for (const size of [4, 6, 8]) {
    const ordered = buildDeck(size, () => 1 - Number.EPSILON);
    assert.deepEqual(ids(ordered), orderedIds(size));
    assert.equal(new Set(ids(ordered)).size, size * size);

    const shuffled = buildDeck(size, () => 0.37);
    assert.deepEqual(
      [...shuffled].sort((a, b) => a.id - b.id),
      ordered,
    );
    assert.ok(shuffled.every((card) => !card.matched && !card.flipped));

    const symbolCounts = new Map();
    shuffled.forEach(({ sym }) => symbolCounts.set(sym, (symbolCounts.get(sym) || 0) + 1));
    if (size < 8) {
      assert.equal(symbolCounts.size, size * size / 2);
      assert.ok([...symbolCounts.values()].every((count) => count === 2));
    } else {
      // Hard already reuses eight symbols after exhausting the 24-symbol
      // catalog; retain its existing card identities and matching behavior.
      assert.equal(symbolCounts.size, 24);
      assert.equal([...symbolCounts.values()].filter((count) => count === 4).length, 8);
      assert.equal([...symbolCounts.values()].filter((count) => count === 2).length, 16);
    }
  }
});

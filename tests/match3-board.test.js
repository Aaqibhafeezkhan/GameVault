import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard } from '../src/games/Match3/board.js';

function assertInitialBoard(board) {
  assert.equal(board.length, 8);
  assert.equal(new Set(board).size, 8, 'rows must be independent arrays');
  for (let r = 0; r < 8; r++) {
    assert.equal(board[r].length, 8);
    for (let c = 0; c < 8; c++) {
      const gem = board[r][c];
      assert.ok(Number.isInteger(gem) && gem >= 0 && gem < 6, `valid gem at (${r}, ${c})`);
      if (c >= 2) {
        assert.ok(
          gem !== board[r][c - 1] || gem !== board[r][c - 2],
          `no horizontal match ending at (${r}, ${c})`,
        );
      }
      if (r >= 2) {
        assert.ok(
          gem !== board[r - 1][c] || gem !== board[r - 2][c],
          `no vertical match ending at (${r}, ${c})`,
        );
      }
    }
  }
}

function boundedRandom(t, random) {
  let calls = 0;
  t.mock.method(Math, 'random', () => {
    assert.ok(++calls <= 64, 'generation must not retry random draws');
    return random();
  });
}

for (const value of [0, 1 / 6, 2 / 6, 3 / 6, 4 / 6, 5 / 6, 1 - Number.EPSILON]) {
  test(`initial board has no matches with constant randomness ${value}`, (t) => {
    // Unfiltered generation would fill the entire board with a single gem.
    boundedRandom(t, () => value);
    assertInitialBoard(createBoard());
  });
}

test('initial boards have no matches across deterministic random sequences', (t) => {
  for (let seed = 1; seed <= 32; seed++) {
    let state = seed;
    boundedRandom(t, () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    });
    assertInitialBoard(createBoard());
    t.mock.restoreAll();
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createBoard, createPlayableBoard, ensurePlayableBoard, findMatches, hasLegalMove, hasMatches, reshuffleBoard } from '../src/games/Match3/board.js';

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

function deadBoard() {
  return [
    [0, 1, 0, 1, 0, 1, 0, 1],
    [2, 3, 2, 3, 2, 3, 2, 3],
    [0, 1, 0, 1, 0, 1, 0, 1],
    [2, 3, 2, 3, 2, 3, 2, 3],
    [0, 1, 0, 1, 0, 1, 0, 1],
    [2, 3, 2, 3, 2, 3, 2, 3],
    [0, 1, 0, 1, 0, 1, 0, 1],
    [2, 3, 2, 3, 2, 3, 2, 3],
  ];
}

function playableBoard() {
  const board = deadBoard();
  board[0] = [0, 0, 2, 0, 1, 0, 1, 0];
  return board;
}

function assertNoMatches(board) {
  assert.equal(hasMatches(board), false);
  assert.ok(findMatches(board).every((row) => row.every((value) => value === false)));
}

test('deadBoard fixture has no immediate matches and no legal swap', () => {
  assertNoMatches(deadBoard());
  assert.equal(hasLegalMove(deadBoard()), false);
});

test('hasLegalMove finds a swap that creates a match', () => {
  const board = playableBoard();
  assertNoMatches(board);
  assert.equal(hasLegalMove(board), true);
});

test('ensurePlayableBoard leaves a playable board unchanged', () => {
  const board = playableBoard();
  assert.equal(ensurePlayableBoard(board), board);
});

test('ensurePlayableBoard reshuffles a dead board into a playable one', (t) => {
  let state = 7;
  t.mock.method(Math, 'random', () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  });
  const result = ensurePlayableBoard(deadBoard());
  assert.equal(result.length, 8);
  assert.equal(new Set(result).size, 8);
  assertInitialBoard(result);
  assertNoMatches(result);
  assert.equal(hasLegalMove(result), true);
});

test('reshuffleBoard keeps the dimensions and produces no matches with a legal move', (t) => {
  for (const value of [0, 1 / 6, 0.5, 1 - Number.EPSILON]) {
    t.mock.method(Math, 'random', () => value);
    const result = reshuffleBoard(deadBoard());
    assert.equal(result.length, 8, `rows for random ${value}`);
    assert.equal(new Set(result).size, 8, `row copies for random ${value}`);
    for (const row of result) assert.equal(row.length, 8, `cols for random ${value}`);
    assertNoMatches(result);
    assert.equal(hasLegalMove(result), true);
    t.mock.restoreAll();
  }
});

test('createPlayableBoard always produces a board with no matches and a legal move', (t) => {
  for (let seed = 1; seed <= 24; seed++) {
    let state = seed;
    t.mock.method(Math, 'random', () => {
      state = (state * 1664525 + 1013904223) >>> 0;
      return state / 0x100000000;
    });
    const board = createPlayableBoard();
    assertInitialBoard(board);
    assertNoMatches(board);
    assert.equal(hasLegalMove(board), true, `legal move for seed ${seed}`);
    t.mock.restoreAll();
  }
});

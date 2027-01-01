import test from "node:test";
import assert from "node:assert/strict";
import {
  PUZZLES,
  createEmptyBoard,
  cycleCellState,
  generateClues,
  getRunLengths,
  isNonogramSolved,
  updateCellState,
} from "../src/games/Nonogram/puzzle.js";

test("run-length clues count consecutive filled cells and ignore empty gaps", () => {
  assert.deepEqual(getRunLengths([false, true, true, false, true, true, true, false]), [2, 3]);
  assert.deepEqual(getRunLengths([false, false, false]), []);
  assert.deepEqual(getRunLengths([true, true, true]), [3]);
});

test("generates row and column clues from the same rectangular solution grid", () => {
  const solution = [
    [false, true, true, false],
    [true, true, false, false],
    [false, false, true, true],
  ];
  assert.deepEqual(generateClues(solution), {
    rows: [[2], [2], [2]],
    columns: [[1], [2], [1, 1], [1]],
  });
});

test("rejects empty and ragged solution grids", () => {
  assert.throws(() => generateClues([]), TypeError);
  assert.throws(() => generateClues([[true], [true, false]]), TypeError);
});

test("cycles cells through unknown, filled, marked-empty, then unknown", () => {
  assert.equal(cycleCellState(0), 1);
  assert.equal(cycleCellState(1), 2);
  assert.equal(cycleCellState(2), 0);
  assert.throws(() => cycleCellState(3), RangeError);
});

test("cell updates are immutable and ignore out-of-range positions", () => {
  const board = createEmptyBoard(2);
  const next = updateCellState(board, 1, 0);
  assert.notStrictEqual(next, board);
  assert.deepEqual(next, [[0, 0], [1, 0]]);
  assert.deepEqual(board, [[0, 0], [0, 0]]);
  assert.strictEqual(updateCellState(board, 5, 0), board);
  assert.strictEqual(updateCellState(board, 0, 5), board);
});

test("a solution is complete when all and only solution cells are filled", () => {
  const solution = [[true, false], [false, true]];
  assert.equal(isNonogramSolved([[1, 0], [2, 1]], solution), true);
  assert.equal(isNonogramSolved([[1, 0], [1, 1]], solution), false);
  assert.equal(isNonogramSolved([[1, 0], [0, 0]], solution), false);
});

test("three curated puzzles have increasing sizes and clues derived from solution data", () => {
  assert.deepEqual(PUZZLES.map((puzzle) => puzzle.solution.length), [5, 7, 10]);
  for (const puzzle of PUZZLES) {
    const clues = generateClues(puzzle.solution);
    assert.equal(clues.rows.length, puzzle.solution.length);
    assert.equal(clues.columns.length, puzzle.solution.length);
    assert.equal(puzzle.solution.every((row) => row.length === puzzle.solution.length), true);
  }
});

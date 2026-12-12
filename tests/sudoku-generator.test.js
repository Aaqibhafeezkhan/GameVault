import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSudoku, validateSudoku } from '../src/utils/sudokuGenerator.js';

const DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function createSeededRandom(seed) {
  let state = seed >>> 0;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function withSeededRandom(seed, fn) {
  const originalRandom = Math.random;
  Math.random = createSeededRandom(seed);
  try {
    return fn();
  } finally {
    Math.random = originalRandom;
  }
}

function assertGridShape(board, label) {
  assert.equal(board.length, 9, `${label}: expected 9 rows, received ${board.length}`);
  board.forEach((row, rowIndex) => {
    assert.equal(
      Array.isArray(row),
      true,
      `${label}: row ${rowIndex} must be an array, received ${JSON.stringify(row)}`,
    );
    assert.equal(
      row.length,
      9,
      `${label}: row ${rowIndex} must have 9 cells, received ${row.length}`,
    );
  });
}

function sortedDigits(values) {
  return [...values].sort((a, b) => a - b);
}

function assertCompletedBoard(board, label) {
  assertGridShape(board, label);

  for (let row = 0; row < 9; row += 1) {
    assert.deepEqual(
      sortedDigits(board[row]),
      DIGITS,
      `${label}: row ${row} must contain each digit 1-9 exactly once, received ${JSON.stringify(board[row])}`,
    );
  }

  for (let col = 0; col < 9; col += 1) {
    const column = board.map((row) => row[col]);
    assert.deepEqual(
      sortedDigits(column),
      DIGITS,
      `${label}: column ${col} must contain each digit 1-9 exactly once, received ${JSON.stringify(column)}`,
    );
  }

  for (let boxRow = 0; boxRow < 9; boxRow += 3) {
    for (let boxCol = 0; boxCol < 9; boxCol += 3) {
      const box = [];
      for (let row = boxRow; row < boxRow + 3; row += 1) {
        for (let col = boxCol; col < boxCol + 3; col += 1) {
          box.push(board[row][col]);
        }
      }
      assert.deepEqual(
        sortedDigits(box),
        DIGITS,
        `${label}: 3x3 box at rows ${boxRow}-${boxRow + 2} and columns ${boxCol}-${boxCol + 2} must contain each digit 1-9 exactly once, received ${JSON.stringify(box)}`,
      );
    }
  }
}

test('generated solutions satisfy row, column and box constraints across many boards', () => {
  const clueCounts = [22, 28, 36];

  for (const clues of clueCounts) {
    for (let seed = 1; seed <= 8; seed += 1) {
      const { solution } = withSeededRandom(seed, () => generateSudoku(clues));
      assertCompletedBoard(solution, `solution (clues=${clues}, seed=${seed})`);
    }
  }
});

test('generated puzzles keep the documented { puzzle, solution } shape and clue count', () => {
  for (const clues of [22, 28, 36]) {
    const { puzzle, solution } = withSeededRandom(42, () => generateSudoku(clues));

    assertGridShape(puzzle, `puzzle (clues=${clues})`);
    assertGridShape(solution, `solution (clues=${clues})`);

    let blanks = 0;
    for (let row = 0; row < 9; row += 1) {
      for (let col = 0; col < 9; col += 1) {
        const value = puzzle[row][col];
        assert.equal(
          Number.isInteger(value) && value >= 0 && value <= 9,
          true,
          `puzzle (clues=${clues}): cell (${row}, ${col}) must be an integer from 0 to 9, received ${JSON.stringify(value)}`,
        );
        if (value === 0) {
          blanks += 1;
        } else {
          assert.equal(
            value,
            solution[row][col],
            `puzzle (clues=${clues}): filled cell (${row}, ${col}) must match the solution`,
          );
        }
      }
    }

    assert.equal(
      blanks,
      81 - clues,
      `puzzle (clues=${clues}): expected ${81 - clues} blank cells, received ${blanks}`,
    );
  }
});

test('generated puzzle rows are independent copies of the solution', () => {
  const { puzzle, solution } = withSeededRandom(7, () => generateSudoku(28));

  for (let row = 0; row < 9; row += 1) {
    assert.notEqual(
      puzzle[row],
      solution[row],
      `row ${row}: puzzle row must not share the solution array reference`,
    );
  }
});

test('validateSudoku reports no conflicts for a completed generated board and flags duplicates', () => {
  const { solution } = withSeededRandom(3, () => generateSudoku(28));

  const clean = validateSudoku(solution);
  assert.equal(
    clean.flat().some(Boolean),
    false,
    'a completed generated solution should have no conflicts',
  );

  const broken = solution.map((row) => [...row]);
  broken[0][1] = broken[0][0];
  const conflicts = validateSudoku(broken);
  assert.equal(conflicts[0][0], true, 'the first duplicate cell should be flagged');
  assert.equal(conflicts[0][1], true, 'the second duplicate cell should be flagged');
});

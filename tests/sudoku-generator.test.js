import test from 'node:test';
import assert from 'node:assert/strict';
import { generateSudoku, validateSudoku } from '../src/utils/sudokuGenerator.js';

const EXPECTED_DIGITS = [1, 2, 3, 4, 5, 6, 7, 8, 9];

function assertValidGroup(values, label) {
  assert.equal(values.length, 9, `${label} should have 9 cells`);
  const sorted = [...values].sort((a, b) => a - b);
  assert.deepEqual(
    sorted,
    EXPECTED_DIGITS,
    `${label} violated 1-9 uniqueness: [${values.join(', ')}]`,
  );
}

test('generateSudoku produces valid completed boards across multiple runs and clue counts', () => {
  for (const clues of [25, 35, 45]) {
    for (let run = 0; run < 3; run++) {
      const { puzzle, solution } = generateSudoku(clues);

      assert.equal(puzzle.length, 9, 'puzzle must have 9 rows');
      assert.equal(solution.length, 9, 'solution must have 9 rows');

      let nonZeroClues = 0;
      for (let r = 0; r < 9; r++) {
        assert.equal(puzzle[r].length, 9, `puzzle row ${r} must have 9 cols`);
        assertValidGroup(solution[r], `run ${run} (clues=${clues}) row ${r}`);

        for (let c = 0; c < 9; c++) {
          const val = puzzle[r][c];
          if (val !== 0) {
            nonZeroClues++;
            assert.equal(
              val,
              solution[r][c],
              `puzzle clue at (${r}, ${c}) must match solution`,
            );
          }
        }
      }

      assert.equal(nonZeroClues, clues, 'puzzle must contain exact clue count');

      for (let c = 0; c < 9; c++) {
        const col = solution.map((row) => row[c]);
        assertValidGroup(col, `run ${run} (clues=${clues}) col ${c}`);
      }

      for (let boxRow = 0; boxRow < 3; boxRow++) {
        for (let boxCol = 0; boxCol < 3; boxCol++) {
          const box = [];
          for (let r = boxRow * 3; r < boxRow * 3 + 3; r++) {
            for (let c = boxCol * 3; c < boxCol * 3 + 3; c++) {
              box.push(solution[r][c]);
            }
          }
          assertValidGroup(
            box,
            `run ${run} (clues=${clues}) box (${boxRow}, ${boxCol})`,
          );
        }
      }

      const conflicts = validateSudoku(solution);
      assert.equal(
        conflicts.flat().some(Boolean),
        false,
        `validateSudoku reported conflicts on generated solution (run ${run})`,
      );
    }
  }
});

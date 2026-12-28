import test from 'node:test';
import assert from 'node:assert/strict';
import { GRID_SIZES, generateRound } from '../src/games/WordSearch/generator.js';
import { WORD_SEARCH_WORDS } from '../src/utils/wordBank.js';

function seeded(seed) {
  let state = seed;
  return () => {
    state = (state * 1664525 + 1013904223) >>> 0;
    return state / 0x100000000;
  };
}

function assertValidRound(round, size, inputWords) {
  assert.equal(round.grid.length, size, 'grid row count');
  for (const row of round.grid) {
    assert.equal(row.length, size, 'grid column count');
    for (const letter of row) assert.match(letter, /^[A-Z]$/);
  }
  assert.deepEqual(
    round.words,
    round.placements.map((placement) => placement.word),
    'visible words must match placed words',
  );
  for (const word of round.words) {
    assert.ok(inputWords.includes(word), `${word} comes from the word bank`);
  }
  for (const { word, cells } of round.placements) {
    assert.equal(cells.length, word.length);
    assert.equal(
      cells.map(([r, c]) => round.grid[r][c]).join(''),
      word,
      `${word} letters appear in the grid`,
    );
    const dr = cells[1][0] - cells[0][0];
    const dc = cells[1][1] - cells[0][1];
    assert.ok(Math.abs(dr) <= 1 && Math.abs(dc) <= 1 && (dr !== 0 || dc !== 0), 'straight direction');
    cells.forEach(([r, c], index) => {
      assert.ok(r >= 0 && r < size && c >= 0 && c < size, 'cell inside the grid');
      assert.equal(r, cells[0][0] + dr * index, 'contiguous cells');
      assert.equal(c, cells[0][1] + dc * index, 'contiguous cells');
    });
  }
}

test('Easy, Medium, and Hard rounds place every bank word and keep the list in sync', () => {
  for (const difficulty of ['Easy', 'Medium', 'Hard']) {
    const size = GRID_SIZES[difficulty];
    for (const wordList of WORD_SEARCH_WORDS) {
      for (let seed = 1; seed <= 8; seed++) {
        const round = generateRound(size, wordList, { random: seeded(seed) });
        assertValidRound(round, size, wordList);
        assert.equal(round.placements.length, wordList.length, `${difficulty} seed ${seed} places all words`);
        assert.deepEqual(round.words, wordList);
      }
    }
  }
});

test('a word that cannot be placed is removed from the visible round list', () => {
  const wordList = WORD_SEARCH_WORDS[0];
  const size = GRID_SIZES.Easy;
  const round = generateRound(size, wordList, { random: () => 0 });
  assertValidRound(round, size, wordList);
  // A constant draw always retries the same cell, so only the first word fits.
  assert.deepEqual(round.placements.map((placement) => placement.word), ['REACT']);
  assert.deepEqual(round.words, ['REACT']);
  for (const dropped of wordList.slice(1)) {
    assert.ok(!round.words.includes(dropped), `${dropped} is not shown`);
  }
});

test('words longer than the grid are never placed or listed', () => {
  const inputWords = ['REACT', 'CAT', 'VITE', 'DOG'];
  const round = generateRound(3, inputWords, { random: () => 0 });
  assertValidRound(round, 3, inputWords);
  assert.deepEqual(round.words, ['CAT']);
  assert.ok(!round.words.includes('REACT'));
  assert.ok(!round.words.includes('VITE'));
});

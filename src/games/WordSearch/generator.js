export const GRID_SIZES = { Easy: 10, Medium: 12, Hard: 15 };
export const DIRECTIONS = [
  [0, 1],
  [1, 0],
  [1, 1],
  [1, -1],
  [0, -1],
  [-1, 0],
  [-1, -1],
  [-1, 1],
];
const PLACEMENT_ATTEMPTS = 100;
const GRID_ATTEMPTS = 10;

export function buildGrid(size, words, random = Math.random) {
  const grid = Array.from({ length: size }, () => Array(size).fill(""));
  const placements = [];

  for (const word of words) {
    let placed = false;
    for (let tries = 0; tries < PLACEMENT_ATTEMPTS && !placed; tries++) {
      const [dr, dc] =
        DIRECTIONS[Math.floor(random() * DIRECTIONS.length)];
      const row = Math.floor(random() * size);
      const col = Math.floor(random() * size);
      const cells = [];
      let valid = true;
      for (let i = 0; i < word.length; i++) {
        const r = row + dr * i,
          c = col + dc * i;
        if (r < 0 || r >= size || c < 0 || c >= size) {
          valid = false;
          break;
        }
        if (grid[r][c] && grid[r][c] !== word[i]) {
          valid = false;
          break;
        }
        cells.push([r, c]);
      }
      if (valid) {
        cells.forEach(([r, c], i) => (grid[r][c] = word[i]));
        placements.push({ word, cells });
        placed = true;
      }
    }
  }

  for (let r = 0; r < size; r++) {
    for (let c = 0; c < size; c++) {
      if (!grid[r][c])
        grid[r][c] = String.fromCharCode(65 + Math.floor(random() * 26));
    }
  }
  return { grid, placements };
}

// Generate a round whose visible word list contains only words that were
// actually placed in the grid. Retries take the best grid seen, so a word that
// does not fit the board can never leave the round impossible to finish.
export function generateRound(size, words, options = {}) {
  const random =
    typeof options.random === "function" ? options.random : Math.random;
  const attempts =
    Number.isInteger(options.attempts) && options.attempts > 0
      ? options.attempts
      : GRID_ATTEMPTS;
  let best = null;
  for (let attempt = 0; attempt < attempts; attempt++) {
    const candidate = buildGrid(size, words, random);
    if (!best || candidate.placements.length > best.placements.length) {
      best = candidate;
    }
    if (candidate.placements.length === words.length) break;
  }
  return {
    grid: best.grid,
    placements: best.placements,
    words: best.placements.map((placement) => placement.word),
  };
}

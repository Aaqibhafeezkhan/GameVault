export const COLS = 8;
export const ROWS = 8;
const COLORS = 6;

export function randomGem() {
  return Math.floor(Math.random() * COLORS);
}

export function createBoard() {
  const board = Array.from({ length: ROWS }, () => Array(COLS).fill(null));
  const gems = Array.from({ length: COLORS }, (_, i) => i);
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS; c++) {
      const available = gems.filter((gem) => {
        const horizontal =
          c >= 2 && board[r][c - 1] === gem && board[r][c - 2] === gem;
        const vertical =
          r >= 2 && board[r - 1][c] === gem && board[r - 2][c] === gem;
        return !horizontal && !vertical;
      });
      // At most two of the six colors are excluded, so no retries are needed.
      board[r][c] = available[Math.floor(Math.random() * available.length)];
    }
  }
  return board;
}

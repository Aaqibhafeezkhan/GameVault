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

export function findMatches(board) {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const matched = Array.from({ length: rows }, () => Array(cols).fill(false));
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols - 2; c++) {
      const v = board[r][c];
      if (v !== null && v === board[r][c + 1] && v === board[r][c + 2]) {
        let k = c;
        while (k < cols && board[r][k] === v) {
          matched[r][k] = true;
          k++;
        }
      }
    }
  }
  for (let c = 0; c < cols; c++) {
    for (let r = 0; r < rows - 2; r++) {
      const v = board[r][c];
      if (v !== null && v === board[r + 1][c] && v === board[r + 2][c]) {
        let k = r;
        while (k < rows && board[k][c] === v) {
          matched[k][c] = true;
          k++;
        }
      }
    }
  }
  return matched;
}

export function hasMatches(board) {
  return findMatches(board).some((row) => row.some(Boolean));
}

function hasLineAt(board, row, col) {
  const gem = board[row][col];
  if (gem === null || gem === undefined) return false;
  const rows = board.length;
  const cols = board[0].length;
  let horizontal = 1;
  for (let c = col - 1; c >= 0 && board[row][c] === gem; c--) horizontal++;
  for (let c = col + 1; c < cols && board[row][c] === gem; c++) horizontal++;
  if (horizontal >= 3) return true;
  let vertical = 1;
  for (let r = row - 1; r >= 0 && board[r][col] === gem; r--) vertical++;
  for (let r = row + 1; r < rows && board[r][col] === gem; r++) vertical++;
  return vertical >= 3;
}

// Returns true when an adjacent swap of two different gems would make a line of
// three or more. The board is left unchanged.
export function hasLegalMove(board) {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  for (let r = 0; r < rows; r++) {
    for (let c = 0; c < cols; c++) {
      const gem = board[r][c];
      if (c + 1 < cols && board[r][c + 1] !== gem) {
        const right = board[r][c + 1];
        board[r][c] = right;
        board[r][c + 1] = gem;
        const legal = hasLineAt(board, r, c) || hasLineAt(board, r, c + 1);
        board[r][c] = gem;
        board[r][c + 1] = right;
        if (legal) return true;
      }
      if (r + 1 < rows && board[r + 1][c] !== gem) {
        const below = board[r + 1][c];
        board[r][c] = below;
        board[r + 1][c] = gem;
        const legal = hasLineAt(board, r, c) || hasLineAt(board, r + 1, c);
        board[r][c] = gem;
        board[r + 1][c] = below;
        if (legal) return true;
      }
    }
  }
  return false;
}

// Reshuffles the gems in place until the board has no immediate matches and at
// least one legal move. Falls back to a fresh playable board if the current gem
// counts cannot be arranged that way.
export function reshuffleBoard(board) {
  const rows = board.length;
  const cols = board[0]?.length ?? 0;
  const gems = board.flat();
  for (let attempt = 0; attempt < 20; attempt++) {
    for (let i = gems.length - 1; i > 0; i--) {
      const j = Math.floor(Math.random() * (i + 1));
      [gems[i], gems[j]] = [gems[j], gems[i]];
    }
    const shuffled = Array.from({ length: rows }, (_, r) => gems.slice(r * cols, (r + 1) * cols));
    if (!hasMatches(shuffled) && hasLegalMove(shuffled)) return shuffled;
  }
  return createPlayableBoard();
}

function fallbackPlayableBoard() {
  const board = Array.from({ length: ROWS }, (_, r) =>
    Array.from({ length: COLS }, (_, c) => (r % 2 === 0 ? c % 2 : 2 + (c % 2))),
  );
  board[0] = [0, 0, 2, 0, 1, 0, 1, 0];
  return board;
}

export function createPlayableBoard() {
  for (let attempt = 0; attempt < 100; attempt++) {
    const board = createBoard();
    if (hasLegalMove(board)) return board;
  }
  return fallbackPlayableBoard();
}

// Returns board unchanged when it already has a legal move; reshuffles only a
// dead board into a playable one.
export function ensurePlayableBoard(board) {
  return hasLegalMove(board) ? board : reshuffleBoard(board);
}

export const SIZE = 8;
export const EMPTY = 0;
export const RED = 1;
export const BLACK = 2;
export const RED_KING = 3;
export const BLACK_KING = 4;

export function initialBoard() {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  for (let r = 0; r < 3; r++) {
    for (let c = 0; c < SIZE; c++) {
      if ((r + c) % 2 === 1) board[r][c] = BLACK;
    }
  }
  for (let r = 5; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if ((r + c) % 2 === 1) board[r][c] = RED;
    }
  }
  return board;
}

export function getValidMoves(board, player) {
  const moves = [];
  const isKing = (piece) => piece === RED_KING || piece === BLACK_KING;
  const forward = player === RED ? -1 : 1;
  const dirs = [];
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      const piece = board[r][c];
      if (
        piece === player ||
        (piece === RED_KING && player === RED) ||
        (piece === BLACK_KING && player === BLACK)
      ) {
        if (isKing(piece)) dirs.push([-1, -1], [-1, 1], [1, -1], [1, 1]);
        else dirs.push([forward, -1], [forward, 1]);

        for (const [dr, dc] of dirs) {
          // Normal move
          let nr = r + dr,
            nc = c + dc;
          if (
            nr >= 0 &&
            nr < SIZE &&
            nc >= 0 &&
            nc < SIZE &&
            board[nr][nc] === EMPTY
          ) {
            moves.push({ from: [r, c], to: [nr, nc], jump: null });
          }
          // Jump move
          let jr = nr + dr,
            jc = nc + dc;
          if (
            jr >= 0 &&
            jr < SIZE &&
            jc >= 0 &&
            jc < SIZE &&
            board[jr][jc] === EMPTY &&
            board[nr][nc] !== EMPTY &&
            board[nr][nc] !== player &&
            board[nr][nc] !== (player === RED ? RED_KING : BLACK_KING)
          ) {
            moves.push({ from: [r, c], to: [jr, jc], jump: [nr, nc] });
          }
        }
        dirs.length = 0;
      }
    }
  }
  // If jumps are available, must take a jump (simplified requirement)
  const jumps = moves.filter((m) => m.jump);
  return jumps.length > 0 ? jumps : moves;
}

export function getCaptureContinuations(board, player, [row, col]) {
  return getValidMoves(board, player).filter(
    (move) => move.jump && move.from[0] === row && move.from[1] === col,
  );
}

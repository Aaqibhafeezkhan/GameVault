export const PUZZLES = [
  {
    id: "heart",
    name: "Heart",
    difficulty: "Easy",
    solution: [
      "01110",
      "11111",
      "11111",
      "01110",
      "00100",
    ],
  },
  {
    id: "smile",
    name: "Smile",
    difficulty: "Medium",
    solution: [
      "0011100",
      "0100010",
      "1000001",
      "1010101",
      "1001001",
      "0100010",
      "0011100",
    ],
  },
  {
    id: "rocket",
    name: "Rocket",
    difficulty: "Hard",
    solution: [
      "0000010000",
      "0000110000",
      "0001110000",
      "0011111000",
      "0111111100",
      "0001110000",
      "0001110000",
      "0001010000",
      "0010001000",
      "0110001100",
    ],
  },
].map((puzzle) => ({
  ...puzzle,
  solution: puzzle.solution.map((row) => [...row].map((cell) => cell === "1")),
}));

export function getRunLengths(line) {
  const runs = [];
  let current = 0;
  for (const filled of line) {
    if (filled) {
      current += 1;
    } else if (current > 0) {
      runs.push(current);
      current = 0;
    }
  }
  if (current > 0) runs.push(current);
  return runs;
}

export function generateClues(solution) {
  if (!Array.isArray(solution) || solution.length === 0 ||
      !solution.every((row) => Array.isArray(row) && row.length === solution[0].length)) {
    throw new TypeError("A non-empty rectangular solution grid is required");
  }
  const columns = Array.from({ length: solution[0].length }, (_, column) =>
    solution.map((row) => Boolean(row[column])),
  );
  return {
    rows: solution.map((row) => getRunLengths(row)),
    columns: columns.map((column) => getRunLengths(column)),
  };
}

export function createEmptyBoard(size) {
  if (!Number.isInteger(size) || size < 1) {
    throw new RangeError("Board size must be a positive integer");
  }
  return Array.from({ length: size }, () => Array(size).fill(0));
}

export function cycleCellState(state) {
  if (!Number.isInteger(state) || state < 0 || state > 2) {
    throw new RangeError("Cell state must be unknown (0), filled (1), or marked empty (2)");
  }
  return (state + 1) % 3;
}

export function updateCellState(board, row, column) {
  if (!Array.isArray(board) || !Number.isInteger(row) || !Number.isInteger(column) ||
      !board[row] || column < 0 || column >= board[row].length) {
    return board;
  }
  const next = board.map((cells) => [...cells]);
  next[row][column] = cycleCellState(next[row][column]);
  return next;
}

/** A puzzle is complete when every solution cell is filled and no incorrect cell is filled. */
export function isNonogramSolved(board, solution) {
  if (!Array.isArray(board) || !Array.isArray(solution) ||
      board.length !== solution.length ||
      !solution.every((row, index) => Array.isArray(board[index]) && board[index].length === row.length)) {
    return false;
  }
  return solution.every((row, r) =>
    row.every((filled, c) => filled ? board[r][c] === 1 : board[r][c] !== 1),
  );
}

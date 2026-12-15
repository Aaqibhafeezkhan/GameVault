import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, EMPTY, RED, BLACK, RED_KING, BLACK_KING, getValidMoves, getCaptureContinuations } from '../src/games/Checkers/rules.js';

test('capture continuation follows the same piece until its chain ends', () => {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  board[5][0] = RED;
  board[4][1] = BLACK;
  board[2][3] = BLACK;
  board[5][6] = RED;
  board[4][5] = BLACK;
  assert.deepEqual(getCaptureContinuations(board, RED, [5, 0]), [
    { from: [5, 0], to: [3, 2], jump: [4, 1] },
  ]);
  board[5][0] = EMPTY;
  board[4][1] = EMPTY;
  board[3][2] = RED;
  assert.deepEqual(getCaptureContinuations(board, RED, [3, 2]), [
    { from: [3, 2], to: [1, 4], jump: [2, 3] },
  ]);
  assert.deepEqual(getCaptureContinuations(board, RED, [5, 0]), []);
  board[3][2] = EMPTY;
  board[2][3] = EMPTY;
  board[1][4] = RED;
  assert.deepEqual(getCaptureContinuations(board, RED, [1, 4]), []);
  assert.equal(getValidMoves(board, RED).length, 1);
});

test('an established king can continue a capture in either direction', () => {
  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  board[3][2] = BLACK_KING;
  board[2][1] = RED;
  board[4][3] = RED;
  assert.deepEqual(getCaptureContinuations(board, BLACK, [3, 2]), [
    { from: [3, 2], to: [1, 0], jump: [2, 1] },
    { from: [3, 2], to: [5, 4], jump: [4, 3] },
  ]);
});

for (const [name, player, king, opponent, opposingKing, forward] of [
  ['Red', RED, RED_KING, BLACK, BLACK_KING, -1],
  ['Black', BLACK, BLACK_KING, RED, RED_KING, 1],
]) {
  for (const [rank, piece] of [['regular piece', player], ['king', king]]) {
    test(`${name} ${rank} cannot capture either friendly rank`, () => {
      for (const friendly of [player, king]) {
        const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
        board[4][3] = piece;
        board[4 + forward][4] = friendly;
        const moves = getValidMoves(board, player);
        assert.ok(moves.length > 0);
        assert.ok(moves.every(({ jump }) => jump === null));
      }
    });

    test(`${name} ${rank} must capture either opposing rank when possible`, () => {
      for (const enemy of [opponent, opposingKing]) {
        const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
        board[4][3] = piece;
        board[4 + forward][4] = enemy;
        assert.deepEqual(getValidMoves(board, player), [
          { from: [4, 3], to: [4 + 2 * forward, 5], jump: [4 + forward, 4] },
        ]);
      }
    });
  }
}

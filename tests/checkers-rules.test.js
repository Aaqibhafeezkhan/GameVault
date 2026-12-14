import test from 'node:test';
import assert from 'node:assert/strict';
import { SIZE, EMPTY, RED, BLACK, RED_KING, BLACK_KING, getValidMoves } from '../src/games/Checkers/rules.js';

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

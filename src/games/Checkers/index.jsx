import { useState, useCallback } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";

import { SIZE, EMPTY, RED, BLACK, RED_KING, BLACK_KING, getValidMoves, getCaptureContinuations } from "./rules.js";
function initialBoard() {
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

function applyMove(board, move, player) {
  const newBoard = board.map((row) => [...row]);
  const piece = newBoard[move.from[0]][move.from[1]];
  newBoard[move.from[0]][move.from[1]] = EMPTY;

  let newPiece = piece;
  // King promotion
  if (player === RED && move.to[0] === 0) newPiece = RED_KING;
  if (player === BLACK && move.to[0] === SIZE - 1) newPiece = BLACK_KING;

  newBoard[move.to[0]][move.to[1]] = newPiece;
  if (move.jump) newBoard[move.jump[0]][move.jump[1]] = EMPTY;
  return newBoard;
}

function nextCaptures(board, move, nextBoard, player) {
  const [fromRow, fromCol] = move.from;
  const [toRow, toCol] = move.to;
  // Reaching the king row finishes a man's turn.
  if (!move.jump || board[fromRow][fromCol] !== nextBoard[toRow][toCol]) return [];
  return getCaptureContinuations(nextBoard, player, move.to);
}

// Very basic random AI
function makeAiMove(board) {
  const moves = getValidMoves(board, BLACK);
  if (moves.length === 0) return null;
  // Pick jump if available, otherwise random
  const jumps = moves.filter((m) => m.jump);
  if (jumps.length > 0) return jumps[Math.floor(Math.random() * jumps.length)];
  return moves[Math.floor(Math.random() * moves.length)];
}

function checkWin(board) {
  let red = 0,
    black = 0;
  for (let r = 0; r < SIZE; r++) {
    for (let c = 0; c < SIZE; c++) {
      if (board[r][c] === RED || board[r][c] === RED_KING) red++;
      if (board[r][c] === BLACK || board[r][c] === BLACK_KING) black++;
    }
  }
  if (red === 0) return BLACK;
  if (black === 0) return RED;
  if (getValidMoves(board, RED).length === 0) return BLACK;
  if (getValidMoves(board, BLACK).length === 0) return RED;
  return null;
}

export default function Checkers() {
  const [board, setBoard] = useState(initialBoard);
  const [selected, setSelected] = useState(null);
  const [captureFrom, setCaptureFrom] = useState(null);
  const [turn, setTurn] = useState(RED); // RED is player
  const [winner, setWinner] = useState(null);
  const { setScore, setGameOver } = useGameShell();

  const validMoves = captureFrom
    ? getCaptureContinuations(board, RED, captureFrom)
    : getValidMoves(board, RED);

  const handleSquareClick = useCallback(
    (r, c) => {
      if (winner || turn !== RED) return;

      const piece = board[r][c];

      // Select piece
      if (piece === RED || piece === RED_KING) {
        if (validMoves.some((m) => m.from[0] === r && m.from[1] === c)) {
          setSelected([r, c]);
        }
        return;
      }

      // Move piece
      if (selected && piece === EMPTY) {
        const move = validMoves.find(
          (m) =>
            m.from[0] === selected[0] &&
            m.from[1] === selected[1] &&
            m.to[0] === r &&
            m.to[1] === c,
        );
        if (move) {
          const newBoard = applyMove(board, move, RED);
          setBoard(newBoard);
          setScore((s) => s + (move.jump ? 50 : 10));

          if (nextCaptures(board, move, newBoard, RED).length > 0) {
            setCaptureFrom(move.to);
            setSelected(move.to);
            return;
          }
          setCaptureFrom(null);
          setSelected(null);
          const winResult = checkWin(newBoard);
          if (winResult) {
            setWinner(winResult);
            if (winResult === RED) setScore((s) => s + 500);
            setGameOver(true);
          } else {
            setTurn(BLACK);
            setTimeout(() => {
              let aiMove = makeAiMove(newBoard);
              if (aiMove) {
                let boardAfterAi = newBoard;
                while (aiMove) {
                  const nextBoard = applyMove(boardAfterAi, aiMove, BLACK);
                  const continuations = nextCaptures(boardAfterAi, aiMove, nextBoard, BLACK);
                  boardAfterAi = nextBoard;
                  aiMove = continuations[Math.floor(Math.random() * continuations.length)];
                }
                setBoard(boardAfterAi);
                const nextWin = checkWin(boardAfterAi);
                if (nextWin) {
                  setWinner(nextWin);
                  setGameOver(true);
                } else {
                  setTurn(RED);
                }
              } else {
                setWinner(RED);
                setScore((s) => s + 500);
                setGameOver(true);
              }
            }, 600);
          }
        }
      }
    },
    [board, selected, turn, winner, validMoves, setScore, setGameOver],
  );

  const newGame = useCallback(() => {
    setBoard(initialBoard());
    setSelected(null);
    setCaptureFrom(null);
    setTurn(RED);
    setWinner(null);
    setScore(0);
    setGameOver(false);
  }, [setScore, setGameOver]);

  return (
    <SWrapper>
      <SInfo>
        {winner
          ? winner === RED
            ? "🎉 You Win!"
            : "💻 AI Wins"
          : turn === RED
            ? "Your Turn (Red)"
            : "AI Turn (Black)"}
      </SInfo>
      <SBoard>
        {board.map((row, r) =>
          row.map((piece, c) => {
            const isDark = (r + c) % 2 === 1;
            const isSelected =
              selected && selected[0] === r && selected[1] === c;
            const isTarget =
              selected &&
              validMoves.some(
                (m) =>
                  m.from[0] === selected[0] &&
                  m.from[1] === selected[1] &&
                  m.to[0] === r &&
                  m.to[1] === c,
              );
            return (
              <SSquare
                key={`${r}-${c}`}
                $dark={isDark}
                onClick={() => handleSquareClick(r, c)}
              >
                {isTarget && <STargetIndicator />}
                {piece !== EMPTY && (
                  <SPiece
                    $player={piece === RED || piece === RED_KING ? RED : BLACK}
                    $selected={isSelected}
                  >
                    {(piece === RED_KING || piece === BLACK_KING) && "♔"}
                  </SPiece>
                )}
              </SSquare>
            );
          }),
        )}
      </SBoard>
      {winner && <SNewBtn onClick={newGame}>Play Again</SNewBtn>}
    </SWrapper>
  );
}

const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[4]}px;
`;
const SInfo = styled.div`
  font-family: ${theme.font.display};
  font-size: 1.5rem;
  color: ${theme.colors.text};
`;
const SBoard = styled.div`
  display: grid;
  grid-template-columns: repeat(${SIZE}, 40px);
  border: 4px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  overflow: hidden;
  @media (min-width: 500px) {
    grid-template-columns: repeat(${SIZE}, 50px);
  }
`;
const SSquare = styled.div`
  width: 40px;
  height: 40px;
  background: ${(p) => (p.$dark ? "#2a2a3d" : "#e8e8f0")};
  display: flex;
  align-items: center;
  justify-content: center;
  position: relative;
  @media (min-width: 500px) {
    width: 50px;
    height: 50px;
  }
`;
const SPiece = styled.div`
  width: 32px;
  height: 32px;
  border-radius: 50%;
  background: ${(p) =>
    p.$player === RED ? theme.colors.danger : theme.colors.surface};
  border: 2px solid
    ${(p) =>
      p.$selected
        ? theme.colors.warning
        : p.$player === RED
          ? "#aa2d45"
          : theme.colors.textMuted};
  box-shadow:
    inset 0 3px 5px rgba(255, 255, 255, 0.2),
    0 3px 4px rgba(0, 0, 0, 0.3);
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 1.2rem;
  color: #fff;
  transition: transform 150ms ease-out;
  transform: ${(p) => (p.$selected ? "scale(1.1)" : "scale(1)")};
  @media (min-width: 500px) {
    width: 40px;
    height: 40px;
    font-size: 1.5rem;
  }
`;
const STargetIndicator = styled.div`
  width: 12px;
  height: 12px;
  border-radius: 50%;
  background: ${theme.colors.warning}88;
`;
const SNewBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.accent};
  color: ${theme.colors.accent};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.9rem;
  cursor: pointer;
  &:hover {
    background: ${theme.colors.accent};
    color: #fff;
  }
`;

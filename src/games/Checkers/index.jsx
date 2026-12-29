import { useState, useCallback, useEffect, useRef } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";

import { SIZE, EMPTY, RED, BLACK, RED_KING, BLACK_KING, initialBoard, getValidMoves, getCaptureContinuations } from "./rules.js";

const START_CELL = [5, 0];

function describePiece(piece) {
  if (piece === RED) return "red piece";
  if (piece === RED_KING) return "red king";
  if (piece === BLACK) return "black piece";
  if (piece === BLACK_KING) return "black king";
  return "empty";
}

function targetList(moves) {
  return moves.map((m) => `row ${m.to[0] + 1} column ${m.to[1] + 1}`).join(", ");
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
  const [cursor, setCursor] = useState(START_CELL);
  const [announcement, setAnnouncement] = useState("Red to move.");
  const { setScore, setGameOver } = useGameShell();
  const aiTimeout = useRef(null);
  const cellRefs = useRef({});
  const cancelAiMove = useCallback(() => {
    clearTimeout(aiTimeout.current);
    aiTimeout.current = null;
  }, []);
  useEffect(() => cancelAiMove, [cancelAiMove]);

  const focusSquare = useCallback((r, c) => {
    const node = cellRefs.current[`${r}-${c}`];
    if (node && typeof node.focus === "function") node.focus();
  }, []);

  const validMoves = captureFrom
    ? getCaptureContinuations(board, RED, captureFrom)
    : getValidMoves(board, RED);

  const handleSquareClick = useCallback(
    (r, c) => {
      if (winner) return;

      if (turn !== RED) {
        setAnnouncement("Wait for the AI to move.");
        return;
      }

      const piece = board[r][c];

      // Select piece
      if (piece === RED || piece === RED_KING) {
        const pieceMoves = validMoves.filter(
          (m) => m.from[0] === r && m.from[1] === c,
        );
        if (pieceMoves.length > 0) {
          setSelected([r, c]);
          setAnnouncement(
            `Selected row ${r + 1}, column ${c + 1}. Legal moves: ${targetList(pieceMoves)}.`,
          );
        } else if (captureFrom) {
          setAnnouncement(
            `You must continue with the piece at row ${captureFrom[0] + 1}, column ${captureFrom[1] + 1}.`,
          );
        } else {
          setAnnouncement(
            `The piece at row ${r + 1}, column ${c + 1} has no legal moves.`,
          );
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
          setCursor([r, c]);
          focusSquare(r, c);

          if (nextCaptures(board, move, newBoard, RED).length > 0) {
            setCaptureFrom(move.to);
            setSelected(move.to);
            setAnnouncement(
              `Captured at row ${r + 1}, column ${c + 1}. Continue with the same piece; select a legal move.`,
            );
            return;
          }
          setCaptureFrom(null);
          setSelected(null);
          const winResult = checkWin(newBoard);
          if (winResult) {
            setWinner(winResult);
            if (winResult === RED) setScore((s) => s + 500);
            setGameOver(true);
            setAnnouncement(winResult === RED ? "Red wins!" : "Black wins!");
          } else {
            setTurn(BLACK);
            setAnnouncement(
              `Moved to row ${r + 1}, column ${c + 1}${move.jump ? ", captured a piece" : ""}. Black to move.`,
            );
            aiTimeout.current = setTimeout(() => {
              aiTimeout.current = null;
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
                  setAnnouncement(nextWin === RED ? "Red wins!" : "Black wins!");
                } else {
                  setTurn(RED);
                  setAnnouncement("Black moved. Red to move.");
                }
              } else {
                setWinner(RED);
                setScore((s) => s + 500);
                setGameOver(true);
                setAnnouncement("Red wins! Black has no legal moves.");
              }
            }, 600);
          }
        } else {
          setAnnouncement(
            `Row ${r + 1}, column ${c + 1} is not a legal move for the selected piece.`,
          );
        }
        return;
      }

      if (piece === BLACK || piece === BLACK_KING) {
        setAnnouncement("That is not your piece.");
      } else if (piece === EMPTY && !selected) {
        setAnnouncement("Select a red piece first.");
      }
    },
    [board, selected, turn, winner, validMoves, captureFrom, setScore, setGameOver, focusSquare],
  );

  const handleKeyDown = (event, r, c) => {
    const { key } = event;
    const clamp = (nr, nc) => [
      Math.max(0, Math.min(SIZE - 1, nr)),
      Math.max(0, Math.min(SIZE - 1, nc)),
    ];
    let next = null;
    if (key === "ArrowUp") next = clamp(r - 1, c);
    else if (key === "ArrowDown") next = clamp(r + 1, c);
    else if (key === "ArrowLeft") next = clamp(r, c - 1);
    else if (key === "ArrowRight") next = clamp(r, c + 1);
    else if (key === "Home") next = event.ctrlKey ? [0, 0] : [r, 0];
    else if (key === "End") next = event.ctrlKey ? [SIZE - 1, SIZE - 1] : [r, SIZE - 1];

    if (next) {
      event.preventDefault();
      setCursor(next);
      focusSquare(next[0], next[1]);
      return;
    }

    if (key === "Enter" || key === " " || key === "Spacebar") {
      event.preventDefault();
      handleSquareClick(r, c);
      return;
    }

    if (key === "Escape" && selected && !captureFrom) {
      event.preventDefault();
      setSelected(null);
      setAnnouncement("Selection cleared.");
    }
  };

  const newGame = useCallback(() => {
    cancelAiMove();
    setBoard(initialBoard());
    setSelected(null);
    setCaptureFrom(null);
    setTurn(RED);
    setWinner(null);
    setCursor(START_CELL);
    setAnnouncement("New game. Red to move.");
    setScore(0);
    setGameOver(false);
  }, [cancelAiMove, setScore, setGameOver]);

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
      <SBoard role="grid" aria-label="Checkers board" aria-rowcount={SIZE} aria-colcount={SIZE}>
        {board.map((row, r) => (
          <SRow key={`row-${r}`} role="row" aria-rowindex={r + 1}>
            {row.map((piece, c) => {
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
              const isCursor = cursor[0] === r && cursor[1] === c;
              const label =
                `Row ${r + 1}, column ${c + 1}, ${describePiece(piece)}` +
                (isSelected ? ", selected" : "") +
                (isTarget ? ", legal move" : "");
              return (
                <SSquare
                  key={`${r}-${c}`}
                  ref={(node) => {
                    cellRefs.current[`${r}-${c}`] = node;
                  }}
                  role="gridcell"
                  aria-colindex={c + 1}
                  aria-label={label}
                  aria-selected={Boolean(isSelected)}
                  tabIndex={isCursor ? 0 : -1}
                  $dark={isDark}
                  onFocus={() => setCursor([r, c])}
                  onKeyDown={(event) => handleKeyDown(event, r, c)}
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
            })}
          </SRow>
        ))}
      </SBoard>
      <SLive role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </SLive>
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
  display: flex;
  flex-direction: column;
  border: 4px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  overflow: hidden;
`;
const SRow = styled.div`
  display: grid;
  grid-template-columns: repeat(${SIZE}, 40px);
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
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: -2px;
    z-index: 1;
  }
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
const SLive = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  padding: 0;
  margin: -1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
  border: 0;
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

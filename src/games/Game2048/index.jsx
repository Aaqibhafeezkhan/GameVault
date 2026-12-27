import { useState, useCallback, useEffect, useRef } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { slide2048Row } from "../../utils/gameRules";

const BOARD_SIZE = 4;
const WIN_TILE = 2048;
// Shorter touches, in CSS pixels, are taps and do not move the tiles.
const MIN_SWIPE_DISTANCE = 30;

function createBoard() {
  const board = Array(BOARD_SIZE)
    .fill(null)
    .map(() => Array(BOARD_SIZE).fill(0));
  addRandom(board);
  addRandom(board);
  return board;
}

function addRandom(board) {
  const empty = [];
  for (let r = 0; r < BOARD_SIZE; r++)
    for (let c = 0; c < BOARD_SIZE; c++)
      if (board[r][c] === 0) empty.push([r, c]);
  if (!empty.length) return;
  const [r, c] = empty[Math.floor(Math.random() * empty.length)];
  board[r][c] = Math.random() < 0.9 ? 2 : 4;
}


function move(board, dir) {
  let newBoard = board.map((r) => [...r]);
  let totalGained = 0;
  let changed = false;

  const transform = (b) => {
    if (dir === "left") return b;
    if (dir === "right") return b.map((r) => r.reverse());
    if (dir === "up") return b[0].map((_, i) => b.map((r) => r[i]));
    if (dir === "down") return b[0].map((_, i) => b.map((r) => r[i]).reverse());
  };
  const untransform = (b) => {
    if (dir === "left") return b;
    if (dir === "right") return b.map((r) => r.reverse());
    if (dir === "up") return b[0].map((_, i) => b.map((r) => r[i]));
    if (dir === "down") return b[0].map((_, i) => b.map((r) => r[i]).reverse());
  };

  newBoard = transform(newBoard);
  for (let r = 0; r < BOARD_SIZE; r++) {
    const { row, gained } = slide2048Row(newBoard[r]);
    if (row.join() !== newBoard[r].join()) changed = true;
    newBoard[r] = row;
    totalGained += gained;
  }
  newBoard = untransform(newBoard);
  return { board: newBoard, gained: totalGained, changed };
}

function hasValidMoves(board) {
  for (let r = 0; r < BOARD_SIZE; r++) {
    for (let c = 0; c < BOARD_SIZE; c++) {
      if (board[r][c] === 0) return true;
      if (c < BOARD_SIZE - 1 && board[r][c] === board[r][c + 1]) return true;
      if (r < BOARD_SIZE - 1 && board[r][c] === board[r + 1][c]) return true;
    }
  }
  return false;
}

const TILE_COLORS = {
  0: "#1c1c27",
  2: "#3ef0a1",
  4: "#2ed47a",
  8: "#f0c93e",
  16: "#fc9c5c",
  32: "#fc5c7d",
  64: "#fc5c7d",
  128: "#7c5cfc",
  256: "#5cc8fc",
  512: "#7c5cfc",
  1024: "#fc5c7d",
  2048: "#f0c93e",
};

export default function Game2048() {
  const [board, setBoard] = useState(createBoard);
  const [scoreAdd, setScoreAdd] = useState(0);
  const [won, setWon] = useState(false);
  const { setScore, setGameOver } = useGameShell();
  // Where the only finger on the board started, or null.
  const touchStartRef = useRef(null);

  const handleMove = useCallback(
    (dir) => {
      setBoard((prev) => {
        const { board: newBoard, gained, changed } = move(prev, dir);
        if (!changed) return prev;
        addRandom(newBoard);
        setScoreAdd(gained);
        setScore((s) => s + gained);
        const hasWon = newBoard.some((r) => r.some((c) => c >= WIN_TILE));
        if (hasWon && !won) setWon(true);
        if (!hasValidMoves(newBoard)) setGameOver(true);
        return newBoard;
      });
    },
    [won, setScore, setGameOver],
  );

  useEffect(() => {
    const onKey = (e) => {
      const map = {
        ArrowLeft: "left",
        ArrowRight: "right",
        ArrowUp: "up",
        ArrowDown: "down",
      };
      if (map[e.key]) {
        e.preventDefault();
        handleMove(map[e.key]);
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [handleMove]);

  const handleTouchStart = (e) => {
    const [touch] = e.touches;
    touchStartRef.current = e.touches.length === 1 ? { x: touch.clientX, y: touch.clientY } : null;
  };

  // The board gets no events for a second finger that touches the page elsewhere, so watch the whole page.
  useEffect(() => {
    const onTouchStart = (e) => {
      if (e.touches.length > 1) touchStartRef.current = null;
    };
    window.addEventListener("touchstart", onTouchStart, { capture: true, passive: true });
    return () => window.removeEventListener("touchstart", onTouchStart, { capture: true });
  }, []);

  const handleTouchEnd = (e) => {
    const start = touchStartRef.current;
    touchStartRef.current = null;
    if (!start) return;
    const { clientX: x, clientY: y } = e.changedTouches[0];
    // A touch keeps its first target, so the event also comes here when the finger left the board.
    const board = e.currentTarget.getBoundingClientRect();
    if (x < board.left || x > board.right || y < board.top || y > board.bottom) return;
    const dx = x - start.x;
    const dy = y - start.y;
    if (Math.max(Math.abs(dx), Math.abs(dy)) < MIN_SWIPE_DISTANCE) return;
    if (Math.abs(dx) > Math.abs(dy)) handleMove(dx > 0 ? "right" : "left");
    else handleMove(dy > 0 ? "down" : "up");
  };

  const handleTouchCancel = () => {
    touchStartRef.current = null;
  };

  const restart = () => {
    setBoard(createBoard());
    setScore(0);
    setWon(false);
    setGameOver(false);
  };

  return (
    <SWrapper>
      {won && <SWinBanner>You reached 2048! Keep going!</SWinBanner>}
      <SBoard
        role="grid"
        aria-label="2048 board"
        aria-readonly="true"
        aria-rowcount={BOARD_SIZE}
        aria-colcount={BOARD_SIZE}
        onTouchStart={handleTouchStart}
        onTouchEnd={handleTouchEnd}
        onTouchCancel={handleTouchCancel}
      >
        {board.map((row, r) => (
          <SRow key={r} role="row" aria-rowindex={r + 1}>
            {row.map((val, c) => (
              <STile
                key={c}
                role="gridcell"
                aria-colindex={c + 1}
                aria-label={`Row ${r + 1}, column ${c + 1}: ${val > 0 ? val : "empty"}`}
                $val={val}
              >
                {val > 0 ? val : ""}
              </STile>
            ))}
          </SRow>
        ))}
      </SBoard>
      <SHint>Arrow keys or swipe to slide tiles</SHint>
      <SRestartBtn onClick={restart}>New Game</SRestartBtn>
    </SWrapper>
  );
}

const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[3]}px;
`;
const SWinBanner = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.9rem;
  color: ${theme.colors.warning};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  border: 1px solid ${theme.colors.warning}44;
  border-radius: ${theme.radius.sm};
`;
const SBoard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 8px;
  background: ${theme.colors.border};
  padding: 8px;
  border-radius: ${theme.radius.md};
  /* Otherwise the browser scrolls the page on a vertical swipe and cancels the touch. */
  touch-action: none;
`;
const SRow = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 90px);
  gap: 8px;
`;
// Groups the tiles of a row for assistive technology; the board's grid still lays them out.
const SRow = styled.div`
  display: contents;
`;
const STile = styled.div`
  width: 90px;
  height: 90px;
  background: ${(p) => TILE_COLORS[p.$val] || "#fc5c7d"};
  border-radius: ${theme.radius.sm};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${theme.font.display};
  font-weight: 700;
  font-size: ${(p) => (p.$val > 512 ? "1.2rem" : "1.6rem")};
  color: ${(p) => (p.$val === 0 ? "transparent" : "#0a0a0f")};
  transition: background 100ms ease-out;
`;
const SHint = styled.p`
  font-family: ${theme.font.mono};
  font-size: 0.7rem;
  color: ${theme.colors.textMuted};
`;
const SRestartBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  cursor: pointer;
  transition:
    border-color 150ms ease-out,
    color 150ms ease-out;
  &:hover {
    border-color: ${theme.colors.accent};
    color: ${theme.colors.accent};
  }
`;

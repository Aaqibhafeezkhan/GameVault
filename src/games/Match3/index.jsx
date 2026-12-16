import { useState, useCallback, useRef } from "react";
import styled from "styled-components";
import { useGameTimeouts } from "../../hooks/useGameTimeouts";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { COLS, ROWS, randomGem, createBoard } from "./board.js";

const GEM_COLORS = [
  "#fc5c7d",
  "#7c5cfc",
  "#f0c93e",
  "#3ef0a1",
  "#5cc8fc",
  "#fc9c5c",
];

const GEM_NAMES = ["Pink", "Purple", "Yellow", "Green", "Blue", "Orange"];

function findMatches(board) {
  const matched = Array.from({ length: ROWS }, () => Array(COLS).fill(false));
  for (let r = 0; r < ROWS; r++) {
    for (let c = 0; c < COLS - 2; c++) {
      const v = board[r][c];
      if (v !== null && v === board[r][c + 1] && v === board[r][c + 2]) {
        let k = c;
        while (k < COLS && board[r][k] === v) {
          matched[r][k] = true;
          k++;
        }
      }
    }
  }
  for (let c = 0; c < COLS; c++) {
    for (let r = 0; r < ROWS - 2; r++) {
      const v = board[r][c];
      if (v !== null && v === board[r + 1][c] && v === board[r + 2][c]) {
        let k = r;
        while (k < ROWS && board[k][c] === v) {
          matched[k][c] = true;
          k++;
        }
      }
    }
  }
  return matched;
}

function hasAnyMatches(board) {
  return findMatches(board).some((row) => row.some(Boolean));
}

function applyGravity(board) {
  const nb = board.map((r) => [...r]);
  for (let c = 0; c < COLS; c++) {
    let fill = ROWS - 1;
    for (let r = ROWS - 1; r >= 0; r--) {
      if (nb[r][c] !== null) {
        nb[fill][c] = nb[r][c];
        if (fill !== r) nb[r][c] = null;
        fill--;
      }
    }
    for (let r = fill; r >= 0; r--) nb[r][c] = randomGem();
  }
  return nb;
}

function processMatches(board) {
  const matched = findMatches(board);
  const count = matched.flat().filter(Boolean).length;
  if (!count) return { board, count: 0 };
  const nb = board.map((row, r) =>
    row.map((v, c) => (matched[r][c] ? null : v)),
  );
  return { board: applyGravity(nb), count };
}

export default function Match3() {
  const { scheduleTimeout } = useGameTimeouts();
  const [board, setBoard] = useState(createBoard);
  const [selected, setSelected] = useState(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const gems = useRef([]);
  const [cascade, setCascade] = useState(0);
  const { setScore, setGameOver } = useGameShell();

  const handleClick = useCallback(
    (r, c) => {
      if (!selected) {
        setSelected([r, c]);
        return;
      }
      const [sr, sc] = selected;
      if (sr === r && sc === c) {
        setSelected(null);
        return;
      }
      const adj =
        (Math.abs(sr - r) === 1 && sc === c) ||
        (Math.abs(sc - c) === 1 && sr === r);
      if (!adj) {
        setSelected([r, c]);
        return;
      }
      setSelected(null);

      const nb = board.map((row) => [...row]);
      [nb[sr][sc], nb[r][c]] = [nb[r][c], nb[sr][sc]];

      let cur = nb,
        totalScore = 0,
        level = 1;
      let { board: next, count } = processMatches(cur);
      if (!count) return;
      let cascadeMult = 1;

      const runCascade = (b, mult) => {
        const { board: next2, count: cnt } = processMatches(b);
        if (!cnt) {
          setScore((s) => s + totalScore);
          return;
        }
        totalScore += cnt * 10 * mult;
        scheduleTimeout(() => {
          setBoard(next2);
          runCascade(next2, mult + 1);
        }, 200);
      };

      totalScore += count * 10;
      setBoard(next);
      scheduleTimeout(() => runCascade(next, 2), 200);
    },
    [board, selected, setScore, scheduleTimeout],
  );

  function moveFocus(event, row, column) {
    switch (event.key) {
      case "ArrowLeft": column = Math.max(0, column - 1); break;
      case "ArrowRight": column = Math.min(COLS - 1, column + 1); break;
      case "ArrowUp": row = Math.max(0, row - 1); break;
      case "ArrowDown": row = Math.min(ROWS - 1, row + 1); break;
      case "Home":
        column = 0;
        if (event.ctrlKey) row = 0;
        break;
      case "End":
        column = COLS - 1;
        if (event.ctrlKey) row = ROWS - 1;
        break;
      default: return;
    }
    event.preventDefault();
    const index = row * COLS + column;
    setFocusIndex(index);
    gems.current[index]?.focus();
  }

  return (
    <SWrapper>
      <SGrid role="grid" aria-label="Match 3 board">
        {board.map((row, r) => (
          <SRow key={r} role="row">
            {row.map((gem, c) => {
              const index = r * COLS + c;
              const isSelected = selected?.[0] === r && selected[1] === c;
              return (
                <div key={c} role="gridcell">
                  <SGem
                    ref={(element) => { gems.current[index] = element; }}
                    type="button"
                    aria-label={`${GEM_NAMES[gem]} gem, row ${r + 1}, column ${c + 1}`}
                    aria-pressed={isSelected}
                    tabIndex={focusIndex === index ? 0 : -1}
                    $color={GEM_COLORS[gem]}
                    $selected={isSelected}
                    onFocus={() => setFocusIndex(index)}
                    onKeyDown={(event) => moveFocus(event, r, c)}
                    onClick={() => handleClick(r, c)}
                  />
                </div>
              );
            })}
          </SRow>
        ))}
      </SGrid>
      <SHint>Click or use the arrow keys and Enter or Space to select two adjacent gems</SHint>
    </SWrapper>
  );
}

const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[3]}px;
`;
const SGrid = styled.div`
  display: grid;
  gap: 4px;
`;
const SRow = styled.div`
  display: grid;
  grid-template-columns: repeat(${COLS}, 52px);
  gap: 4px;
`;
const SGem = styled.button`
  display: block;
  padding: 0;
  width: 52px;
  height: 52px;
  border-radius: 50%;
  background: radial-gradient(
    circle at 35% 35%,
    ${(p) => p.$color}ff,
    ${(p) => p.$color}88
  );
  border: ${(p) =>
    p.$selected ? `3px solid #fff` : `2px solid ${p.$color}66`};
  cursor: pointer;
  transition: transform 100ms ease-out;
  &:hover {
    transform: scale(1.1);
  }
  &:focus-visible {
    outline: 2px dashed #fff;
    outline-offset: 1px;
  }
`;
const SHint = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.7rem;
  color: ${theme.colors.textMuted};
`;

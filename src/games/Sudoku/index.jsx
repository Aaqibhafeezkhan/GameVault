import { useState, useCallback, useRef, useEffect } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { generateSudoku, validateSudoku } from "../../utils/sudokuGenerator";
import { useTimer } from "../../hooks/useTimer";

const CLUES = { Easy: 36, Medium: 28, Hard: 22 };

function describeCell(row, col, value, isFixed, hasConflict) {
  const parts = [
    `Row ${row + 1}, column ${col + 1}`,
    value ? String(value) : "empty",
  ];
  if (isFixed) parts.push("fixed clue");
  if (hasConflict) parts.push("conflict");
  return parts.join(", ");
}

export default function Sudoku() {
  const [difficulty, setDifficulty] = useState(null);
  const [board, setBoard] = useState([]);
  const [solution, setSolution] = useState([]);
  const [fixed, setFixed] = useState([]);
  const [selected, setSelected] = useState(null);
  const [focusIndex, setFocusIndex] = useState(0);
  const [conflicts, setConflicts] = useState([]);
  const cellRefs = useRef([]);
  const completed = useRef(false);
  const { setScore, gameOver, setGameOver } = useGameShell();
  const { elapsed, start: startTimer, stop: stopTimer, reset: resetTimer } = useTimer();

  useEffect(() => {
    if (completed.current && !gameOver) {
      completed.current = false;
      setDifficulty(null);
    }
  }, [gameOver]);

  const startGame = useCallback(
    (diff) => {
      completed.current = false;
      const { puzzle, solution: sol } = generateSudoku(CLUES[diff]);
      const fixedCells = puzzle.map((row) => row.map((v) => v !== 0));
      setDifficulty(diff);
      setBoard(puzzle.map((row) => [...row]));
      setSolution(sol);
      setFixed(fixedCells);
      setConflicts(Array.from({ length: 9 }, () => Array(9).fill(false)));
      setSelected(null);
      setFocusIndex(0);
      setScore(0);
      resetTimer();
      startTimer();
    },
    [setScore, resetTimer, startTimer],
  );

  const handleCellSelect = useCallback((r, c) => {
    setSelected([r, c]);
    setFocusIndex(r * 9 + c);
  }, []);

  const applyMove = useCallback(
    (r, c, value, usedHint = false) => {
      if (completed.current || fixed[r]?.[c]) return;
      const nextBoard = board.map((row) => [...row]);
      nextBoard[r][c] = value;
      setBoard(nextBoard);
      setConflicts(validateSudoku(nextBoard));

      const solved = nextBoard.every((row, ri) =>
        row.every((val, ci) => val === solution[ri][ci]),
      );
      if (solved) {
        completed.current = true;
        stopTimer();
        setScore(Math.max(0, 1000 - elapsed * 2));
        setGameOver(true);
      } else if (usedHint) {
        setScore((score) => Math.max(0, score - 50));
      }
    },
    [board, fixed, solution, elapsed, stopTimer, setScore, setGameOver],
  );

  const enterNumber = useCallback(
    (value) => {
      if (selected) applyMove(selected[0], selected[1], value);
    },
    [selected, applyMove],
  );

  const handleKey = useCallback(
    (e) => {
      if (e.altKey || e.ctrlKey || e.metaKey || e.nativeEvent?.isComposing) return;
      if (/^[1-9]$/.test(e.key)) {
        enterNumber(Number(e.key));
      } else if (e.key === "Backspace" || e.key === "0" || e.key === "Delete") {
        enterNumber(0);
      }
    },
    [enterNumber],
  );

  const handleCellKey = useCallback(
    (e, r, c) => {
      if (e.altKey || e.metaKey || e.nativeEvent?.isComposing) return;
      if (e.ctrlKey && e.key !== "Home" && e.key !== "End") return;

      let nextRow = r;
      let nextCol = c;
      switch (e.key) {
        case "ArrowUp":
          nextRow = Math.max(0, r - 1);
          break;
        case "ArrowDown":
          nextRow = Math.min(8, r + 1);
          break;
        case "ArrowLeft":
          nextCol = Math.max(0, c - 1);
          break;
        case "ArrowRight":
          nextCol = Math.min(8, c + 1);
          break;
        case "Home":
          nextCol = 0;
          if (e.ctrlKey) nextRow = 0;
          break;
        case "End":
          nextCol = 8;
          if (e.ctrlKey) nextRow = 8;
          break;
        default: {
          if (e.ctrlKey) return;
          if (/^[1-9]$/.test(e.key)) {
            e.preventDefault?.();
            e.stopPropagation?.();
            applyMove(r, c, Number(e.key));
          } else if (e.key === "Backspace" || e.key === "0" || e.key === "Delete") {
            e.preventDefault?.();
            e.stopPropagation?.();
            applyMove(r, c, 0);
          }
          return;
        }
      }

      e.preventDefault?.();
      e.stopPropagation?.();
      const nextIndex = nextRow * 9 + nextCol;
      setFocusIndex(nextIndex);
      setSelected([nextRow, nextCol]);
      cellRefs.current[nextIndex]?.focus();
    },
    [applyMove],
  );

  const hint = useCallback(() => {
    if (!board.length || completed.current) return;
    const empty = [];
    for (let r = 0; r < 9; r++)
      for (let c = 0; c < 9; c++) if (board[r][c] === 0) empty.push([r, c]);
    if (!empty.length) return;
    const [r, c] = empty[Math.floor(Math.random() * empty.length)];
    applyMove(r, c, solution[r][c], true);
  }, [board, solution, applyMove]);

  const isSelected = (r, c) =>
    selected && selected[0] === r && selected[1] === c;
  const isSameNum = (r, c) =>
    selected &&
    board[r][c] !== 0 &&
    board[r][c] === board[selected[0]][selected[1]];
  const isRelated = (r, c) =>
    selected &&
    (r === selected[0] ||
      c === selected[1] ||
      (Math.floor(r / 3) === Math.floor(selected[0] / 3) &&
        Math.floor(c / 3) === Math.floor(selected[1] / 3)));

  if (!difficulty) {
    return (
      <SDiffScreen>
        <SDiffTitle>Sudoku</SDiffTitle>
        <SDiffDesc>
          Fill every row, column, and 3×3 box with numbers 1-9
        </SDiffDesc>
        <SDiffButtons>
          {["Easy", "Medium", "Hard"].map((d) => (
            <SDiffBtn key={d} onClick={() => startGame(d)}>
              {d} ({CLUES[d]} clues)
            </SDiffBtn>
          ))}
        </SDiffButtons>
      </SDiffScreen>
    );
  }

  return (
    <SWrapper onKeyDown={handleKey}>
      <SGrid role="grid" aria-label="Sudoku board">
        {board.map((row, r) => (
          <SRow key={r} role="row">
            {row.map((val, c) => {
              const index = r * 9 + c;
              const isFixed = Boolean(fixed[r]?.[c]);
              const hasConflict = Boolean(conflicts[r]?.[c]);
              const cellSelected = Boolean(isSelected(r, c));
              return (
                <SGridCell
                  key={c}
                  role="gridcell"
                  aria-readonly={isFixed}
                  aria-selected={cellSelected}
                  aria-invalid={hasConflict || undefined}
                >
                  <SCell
                    ref={(el) => {
                      cellRefs.current[index] = el;
                    }}
                    type="button"
                    tabIndex={index === focusIndex ? 0 : -1}
                    aria-label={describeCell(r, c, val, isFixed, hasConflict)}
                    onClick={() => handleCellSelect(r, c)}
                    onFocus={() => handleCellSelect(r, c)}
                    onKeyDown={(e) => handleCellKey(e, r, c)}
                    $selected={cellSelected}
                    $related={isRelated(r, c)}
                    $sameNum={isSameNum(r, c)}
                    $conflict={hasConflict}
                    $fixed={isFixed}
                    $borderRight={c % 3 === 2 && c !== 8}
                    $borderBottom={r % 3 === 2 && r !== 8}
                  >
                    {val || ""}
                  </SCell>
                </SGridCell>
              );
            })}
          </SRow>
        ))}
      </SGrid>
      <SNumpad>
        {[1, 2, 3, 4, 5, 6, 7, 8, 9].map((n) => (
          <SNumBtn key={n} type="button" onClick={() => enterNumber(n)}>
            {n}
          </SNumBtn>
        ))}
        <SNumBtn
          type="button"
          aria-label="Clear cell"
          onClick={() => enterNumber(0)}
        >
          ✕
        </SNumBtn>
      </SNumpad>
      <SActions>
        <SHintBtn type="button" onClick={hint}>Hint (-50pts)</SHintBtn>
        <STimer>Time: {elapsed}s</STimer>
      </SActions>
    </SWrapper>
  );
}

const SDiffScreen = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[4]}px;
`;
const SDiffTitle = styled.h2`
  font-family: ${theme.font.display};
  font-size: 2rem;
  color: ${theme.colors.text};
`;
const SDiffDesc = styled.p`
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.body};
`;
const SDiffButtons = styled.div`
  display: flex;
  gap: ${theme.space[3]}px;
`;
const SDiffBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.accent};
  color: ${theme.colors.accent};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.85rem;
  cursor: pointer;
  transition: background 150ms ease-out;
  &:hover {
    background: ${theme.colors.accent};
    color: #fff;
  }
`;
const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  width: min(100%, 400px);
  gap: ${theme.space[3]}px;
  outline: none;
`;
const SGrid = styled.div`
  display: grid;
  width: 100%;
  aspect-ratio: 1;
  grid-template-rows: repeat(9, minmax(0, 1fr));
  border: 2px solid ${theme.colors.textMuted};
`;
const SRow = styled.div`
  display: grid;
  grid-template-columns: repeat(9, minmax(0, 1fr));
  min-height: 0;
`;
const SGridCell = styled.div`
  display: flex;
  min-width: 0;
  min-height: 0;
`;
const SCell = styled.button`
  width: 100%;
  height: 100%;
  padding: 0;
  border: none;
  background: ${(p) =>
    p.$selected
      ? theme.colors.accent + "33"
      : p.$conflict
        ? theme.colors.danger + "22"
        : p.$sameNum
          ? theme.colors.accent + "22"
          : p.$related
            ? theme.colors.surfaceAlt
            : theme.colors.surface};
  border-right: ${(p) =>
    p.$borderRight
      ? `2px solid ${theme.colors.textMuted}`
      : `1px solid ${theme.colors.border}`};
  border-bottom: ${(p) =>
    p.$borderBottom
      ? `2px solid ${theme.colors.textMuted}`
      : `1px solid ${theme.colors.border}`};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${theme.font.mono};
  font-size: 1.1rem;
  cursor: pointer;
  color: ${(p) =>
    p.$conflict
      ? theme.colors.danger
      : p.$fixed
        ? theme.colors.text
        : theme.colors.accent};
  font-weight: ${(p) => (p.$fixed ? "700" : "400")};
  transition: background 100ms ease-out;
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: -2px;
  }
`;
const SNumpad = styled.div`
  display: flex;
  gap: 4px;
  flex-wrap: wrap;
  justify-content: center;
  max-width: 400px;
`;
const SNumBtn = styled.button`
  width: 38px;
  height: 38px;
  background: transparent;
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  font-family: ${theme.font.mono};
  font-size: 0.9rem;
  cursor: pointer;
  transition: all 100ms ease-out;
  &:hover {
    border-color: ${theme.colors.accent};
    color: ${theme.colors.accent};
  }
`;
const SActions = styled.div`
  display: flex;
  gap: ${theme.space[4]}px;
  align-items: center;
`;
const SHintBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.warning};
  color: ${theme.colors.warning};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[1]}px ${theme.space[3]}px;
  font-family: ${theme.font.mono};
  font-size: 0.75rem;
  cursor: pointer;
  &:hover {
    background: ${theme.colors.warning}22;
  }
`;
const STimer = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  color: ${theme.colors.textMuted};
`;

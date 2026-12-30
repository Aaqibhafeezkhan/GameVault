import { Fragment, useCallback, useRef, useState } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { PUZZLES, createEmptyBoard, generateClues, isNonogramSolved, updateCellState } from "./puzzle";

const EMPTY = 0;
const FILLED = 1;
const MARKED_EMPTY = 2;

export default function Nonogram() {
  const [puzzle, setPuzzle] = useState(null);
  const [board, setBoard] = useState([]);
  const [moves, setMoves] = useState(0);
  const [mistakes, setMistakes] = useState(0);
  const [focusedCell, setFocusedCell] = useState([0, 0]);
  const [announcement, setAnnouncement] = useState("");
  const cellRefs = useRef({});
  const { setScore, setGameOver, setStatusAnnouncement } = useGameShell();

  const startPuzzle = useCallback((nextPuzzle) => {
    setPuzzle(nextPuzzle);
    setBoard(createEmptyBoard(nextPuzzle.solution.length));
    setMoves(0);
    setMistakes(0);
    setFocusedCell([0, 0]);
    setAnnouncement("");
    setScore(0);
  }, [setScore]);

  const focusCell = useCallback((row, column) => {
    const key = `${row}-${column}`;
    const cell = cellRefs.current[key];
    if (cell) cell.focus();
  }, []);

  const handleCellClick = useCallback((row, column) => {
    if (!puzzle) return;
    const next = updateCellState(board, row, column);
    if (next === board) return;
    const nextState = next[row][column];
    const solutionFilled = puzzle.solution[row][column];
    const nextMoves = moves + 1;
    const nextMistakes = mistakes + (nextState === FILLED && !solutionFilled ? 1 : 0);
    setBoard(next);
    setMoves(nextMoves);
    setMistakes(nextMistakes);
    if (isNonogramSolved(next, puzzle.solution)) {
      const score = Math.max(0, 1000 - nextMoves * 5 - nextMistakes * 25);
      setScore(score);
      setAnnouncement(`${puzzle.name} solved in ${nextMoves} moves.`);
      setStatusAnnouncement(`${puzzle.name} solved. You completed the Nonogram.`);
      setGameOver(true);
    } else if (nextState === FILLED && !solutionFilled) {
      setAnnouncement(`Row ${row + 1}, column ${column + 1} is not part of the picture.`);
    } else if (nextState === FILLED && solutionFilled) {
      setAnnouncement(`Row ${row + 1}, column ${column + 1} filled.`);
    } else if (nextState === MARKED_EMPTY) {
      setAnnouncement(`Row ${row + 1}, column ${column + 1} marked empty.`);
    } else {
      setAnnouncement(`Row ${row + 1}, column ${column + 1} cleared.`);
    }
  }, [board, mistakes, moves, puzzle, setGameOver, setScore, setStatusAnnouncement]);

  const handleCellKeyDown = (event, row, column) => {
    if (!puzzle) return;
    const size = puzzle.solution.length;
    let next = null;
    if (event.key === "ArrowUp") next = [Math.max(0, row - 1), column];
    if (event.key === "ArrowDown") next = [Math.min(size - 1, row + 1), column];
    if (event.key === "ArrowLeft") next = [row, Math.max(0, column - 1)];
    if (event.key === "ArrowRight") next = [row, Math.min(size - 1, column + 1)];
    if (event.key === "Home") next = [row, event.ctrlKey ? 0 : 0];
    if (event.key === "End") next = [row, size - 1];
    if (next) {
      event.preventDefault();
      setFocusedCell(next);
      focusCell(next[0], next[1]);
    }
  };

  if (!puzzle) {
    return (
      <SDifficultyScreen>
        <STitle>Nonogram</STitle>
        <SDescription>Use the row and column clues to reveal three pixel-art pictures.</SDescription>
        <SPuzzleChoices>
          {PUZZLES.map((choice) => (
            <SPuzzleChoice key={choice.id} type="button" onClick={() => startPuzzle(choice)}>
              <strong>{choice.name}</strong>
              <span>{choice.difficulty} · {choice.solution.length} × {choice.solution.length}</span>
            </SPuzzleChoice>
          ))}
        </SPuzzleChoices>
      </SDifficultyScreen>
    );
  }

  const clues = generateClues(puzzle.solution);
  const size = puzzle.solution.length;
  const cellSize = Math.min(42, Math.max(26, Math.floor(300 / size)));

  return (
    <SWrapper>
      <SLiveRegion role="status" aria-live="polite" aria-atomic="true">{announcement}</SLiveRegion>
      <SHeader>
        <div>
          <STitle>{puzzle.name}</STitle>
          <SDescription>{puzzle.difficulty} · {size} × {size}</SDescription>
        </div>
        <SMoves aria-label={`Moves ${moves}; mistakes ${mistakes}`}>
          <span>Moves: <strong>{moves}</strong></span>
          <span>Mistakes: <strong>{mistakes}</strong></span>
        </SMoves>
      </SHeader>
      <SLegend>
        <span><SLegendFill /> Filled</span>
        <span><SLegendEmpty>×</SLegendEmpty> Marked empty</span>
        <span>Unknown cells may stay blank when the picture is complete.</span>
      </SLegend>
      <SScroll aria-label="Nonogram board">
        <SBoard $size={size} style={{ "--cell-size": `${cellSize}px` }}>
          <SBoardCorner aria-hidden="true" />
          {clues.columns.map((runs, column) => (
            <SColumnClue key={column} aria-label={`Column ${column + 1} clues: ${runs.join(", ") || "none"}`}>
              {runs.length ? runs.map((run, index) => <SClue key={index}>{run}</SClue>) : <SClue>0</SClue>}
            </SColumnClue>
          ))}
          {board.map((row, rowIndex) => (
            <Fragment key={rowIndex}>
              <SRowClue aria-label={`Row ${rowIndex + 1} clues: ${clues.rows[rowIndex].join(", ") || "none"}`}>
                {clues.rows[rowIndex].length ? clues.rows[rowIndex].join(" ") : "0"}
              </SRowClue>
              {row.map((state, column) => {
                const isFocused = focusedCell[0] === rowIndex && focusedCell[1] === column;
                const label = state === FILLED ? "filled" : state === MARKED_EMPTY ? "marked empty" : "unknown";
                return (
                  <SCell
                    key={column}
                    ref={(node) => {
                      const key = `${rowIndex}-${column}`;
                      if (node) cellRefs.current[key] = node;
                      else delete cellRefs.current[key];
                    }}
                    type="button"
                    $state={state}
                    aria-label={`Row ${rowIndex + 1}, column ${column + 1}, ${label}`}
                    aria-pressed={state === FILLED}
                    tabIndex={isFocused ? 0 : -1}
                    onFocus={() => setFocusedCell([rowIndex, column])}
                    onClick={() => handleCellClick(rowIndex, column)}
                    onKeyDown={(event) => handleCellKeyDown(event, rowIndex, column)}
                  >
                    {state === MARKED_EMPTY ? "×" : ""}
                  </SCell>
                );
              })}
            </Fragment>
          ))}
        </SBoard>
      </SScroll>
      <SHint>Tap or click a cell to cycle unknown → filled → marked empty → unknown. Use the arrow keys to move and Enter or Space to change the focused cell.</SHint>
      <SRestart type="button" onClick={() => startPuzzle(puzzle)}>Restart puzzle</SRestart>
    </SWrapper>
  );
}

const SDifficultyScreen = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[4]}px;
  max-width: 520px;
  width: 100%;
`;
const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[3]}px;
  width: 100%;
  max-width: 560px;
`;
const STitle = styled.h2`
  margin: 0;
  color: ${theme.colors.text};
  font-family: ${theme.font.display};
  font-size: 1.5rem;
`;
const SDescription = styled.p`
  margin: 0;
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.body};
  font-size: 0.85rem;
  text-align: center;
`;
const SPuzzleChoices = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${theme.space[2]}px;
`;
const SPuzzleChoice = styled.button`
  min-width: 140px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  padding: ${theme.space[3]}px ${theme.space[4]}px;
  border: 1px solid ${theme.colors.accent};
  border-radius: ${theme.radius.sm};
  background: transparent;
  color: ${theme.colors.text};
  cursor: pointer;
  font: inherit;
  &:hover { background: ${theme.colors.accent}18; }
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 2px; }
  strong { color: ${theme.colors.accent}; }
  span { color: ${theme.colors.textMuted}; font-size: 0.78rem; }
`;
const SHeader = styled.div`
  width: 100%;
  display: flex;
  align-items: center;
  justify-content: space-between;
  flex-wrap: wrap;
  gap: ${theme.space[2]}px;
`;
const SMoves = styled.div`
  display: flex;
  flex-wrap: wrap;
  gap: ${theme.space[3]}px;
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.mono};
  font-size: 0.78rem;
  strong { color: ${theme.colors.accent}; }
`;
const SLegend = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: 10px 16px;
  color: ${theme.colors.textMuted};
  font-size: 0.72rem;
  align-items: center;
`;
const SLegendFill = styled.span`
  display: inline-block;
  width: 12px;
  height: 12px;
  vertical-align: middle;
  background: ${theme.colors.accent};
  border: 1px solid ${theme.colors.accent};
`;
const SLegendEmpty = styled.span`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  width: 14px;
  height: 14px;
  color: ${theme.colors.textMuted};
  border: 1px solid ${theme.colors.border};
`;
const SScroll = styled.div`
  max-width: 100%;
  overflow: auto;
  padding: 6px;
`;
const SBoard = styled.div`
  display: grid;
  grid-template-columns: 58px repeat(${(p) => p.$size}, var(--cell-size));
  grid-template-rows: 60px repeat(${(p) => p.$size}, var(--cell-size));
  gap: 2px;
  width: max-content;
  margin: 0 auto;
`;
const SBoardCorner = styled.div`
  border-bottom: 1px solid ${theme.colors.border};
`;
const SColumnClue = styled.div`
  min-width: var(--cell-size);
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  align-items: center;
  gap: 1px;
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.mono};
  font-size: 0.72rem;
  padding-bottom: 3px;
`;
const SRowClue = styled.div`
  display: flex;
  justify-content: flex-end;
  align-items: center;
  padding-right: 6px;
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.mono};
  font-size: 0.72rem;
  white-space: nowrap;
`;
const SClue = styled.span`
  line-height: 1.1;
`;
const SCell = styled.button`
  display: flex;
  align-items: center;
  justify-content: center;
  width: var(--cell-size);
  height: var(--cell-size);
  min-width: 0;
  padding: 0;
  border: 1px solid ${theme.colors.border};
  border-radius: 3px;
  background: ${(p) => p.$state === FILLED ? theme.colors.accent : theme.colors.surfaceAlt};
  color: ${theme.colors.textMuted};
  font: 600 0.8rem ${theme.font.mono};
  cursor: pointer;
  touch-action: manipulation;
  &:hover { border-color: ${theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${theme.colors.warning}; outline-offset: 1px; z-index: 1; }
`;
const SHint = styled.p`
  margin: 0;
  max-width: 480px;
  color: ${theme.colors.textMuted};
  font-size: 0.74rem;
  text-align: center;
  line-height: 1.5;
`;
const SRestart = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  cursor: pointer;
  transition: border-color 150ms ease-out, color 150ms ease-out;
  &:hover { border-color: ${theme.colors.accent}; color: ${theme.colors.accent}; }
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 2px; }
  @media (prefers-reduced-motion: reduce) { transition: none; }
`;

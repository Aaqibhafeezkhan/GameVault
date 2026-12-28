import { useState, useCallback, useRef } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { WORD_SEARCH_WORDS } from "../../utils/wordBank";
import { useTimer } from "../../hooks/useTimer";
import { GRID_SIZES, generateRound } from "./generator";

function isAligned(from, to) {
  const dr = to[0] - from[0];
  const dc = to[1] - from[1];
  return dr === 0 || dc === 0 || Math.abs(dr) === Math.abs(dc);
}

function lineCells(from, to) {
  const dr = Math.sign(to[0] - from[0]);
  const dc = Math.sign(to[1] - from[1]);
  const steps = Math.max(
    Math.abs(to[0] - from[0]),
    Math.abs(to[1] - from[1]),
  );
  const cells = [];
  for (let i = 0; i <= steps; i++) cells.push([from[0] + dr * i, from[1] + dc * i]);
  return cells;
}

export default function WordSearch() {
  const [difficulty, setDifficulty] = useState(null);
  const [grid, setGrid] = useState([]);
  const [placements, setPlacements] = useState([]);
  const [words, setWords] = useState([]);
  const [found, setFound] = useState([]);
  const [selecting, setSelecting] = useState([]);
  const [mouseDown, setMouseDown] = useState(false);
  const [cursor, setCursor] = useState([0, 0]);
  const [keyboardAnchor, setKeyboardAnchor] = useState(null);
  const [announcement, setAnnouncement] = useState("");
  const cellRefs = useRef({});
  const { setScore, setGameOver } = useGameShell();
  const { elapsed, start: startTimer } = useTimer();

  const start = useCallback(
    (diff) => {
      const size = GRID_SIZES[diff];
      const wordList =
        WORD_SEARCH_WORDS[Math.floor(Math.random() * WORD_SEARCH_WORDS.length)];
      const { grid, placements, words: placedWords } = generateRound(
        size,
        wordList,
      );
      setDifficulty(diff);
      setGrid(grid);
      setPlacements(placements);
      setWords(placedWords);
      setFound([]);
      setSelecting([]);
      setCursor([0, 0]);
      setKeyboardAnchor(null);
      setAnnouncement("");
      setScore(0);
      startTimer();
    },
    [setScore, startTimer],
  );

  const getCellKey = (r, c) => `${r}-${c}`;

  const checkSelection = useCallback(
    (cells) => {
      const str = cells.map(([r, c]) => grid[r]?.[c] || "").join("");
      const rstr = str.split("").reverse().join("");
      for (const p of placements) {
        if (found.includes(p.word)) continue;
        const pStr = p.cells.map(([r, c]) => grid[r][c]).join("");
        if (str === pStr || rstr === pStr) {
          const newFound = [...found, p.word];
          setFound(newFound);
          const pts = Math.max(0, 1000 - elapsed * 10);
          setScore((s) => s + pts);
          if (placements.length > 0 && newFound.length === placements.length) {
            setAnnouncement(
              `Found ${p.word}. All ${placements.length} words found! Round complete.`,
            );
            setGameOver(true);
          } else {
            setAnnouncement(
              `Found ${p.word}. ${newFound.length} of ${placements.length} words found.`,
            );
          }
          return true;
        }
      }
      return false;
    },
    [grid, placements, found, elapsed, setScore, setGameOver],
  );

  const isHighlighted = (r, c) =>
    selecting.some(([sr, sc]) => sr === r && sc === c);
  const isFound = (r, c) => {
    for (const p of placements) {
      if (
        found.includes(p.word) &&
        p.cells.some(([pr, pc]) => pr === r && pc === c)
      )
        return true;
    }
    return false;
  };

  const focusCell = useCallback((r, c) => {
    const node = cellRefs.current[getCellKey(r, c)];
    if (node && typeof node.focus === "function") node.focus();
  }, []);

  const handleKeyDown = (event, r, c) => {
    const { key } = event;
    const rows = grid.length;
    const cols = grid[0]?.length || 0;
    const clamp = (nr, nc) => [
      Math.max(0, Math.min(rows - 1, nr)),
      Math.max(0, Math.min(cols - 1, nc)),
    ];
    const steps = {
      ArrowUp: [-1, 0],
      ArrowDown: [1, 0],
      ArrowLeft: [0, -1],
      ArrowRight: [0, 1],
    };
    let next = null;
    if (steps[key]) {
      next = clamp(r + steps[key][0], c + steps[key][1]);
    } else if (key === "Home") {
      next = event.ctrlKey ? [0, 0] : [r, 0];
    } else if (key === "End") {
      next = event.ctrlKey ? [rows - 1, cols - 1] : [r, cols - 1];
    }
    if (next) {
      event.preventDefault();
      setCursor(next);
      if (keyboardAnchor) {
        setSelecting(
          isAligned(keyboardAnchor, next)
            ? lineCells(keyboardAnchor, next)
            : [keyboardAnchor],
        );
      }
      focusCell(next[0], next[1]);
      return;
    }
    if (key === "Enter" || key === " " || key === "Spacebar") {
      event.preventDefault();
      if (!keyboardAnchor) {
        setKeyboardAnchor([r, c]);
        setSelecting([[r, c]]);
        setAnnouncement(
          `Selection started at row ${r + 1}, column ${c + 1}, ${grid[r][c]}. ` +
            "Use arrow keys to extend the word in a straight line, then Enter or Space to finish. Escape cancels.",
        );
      } else {
        const matched = checkSelection(selecting);
        setSelecting([]);
        setKeyboardAnchor(null);
        if (!matched) setAnnouncement("No word found. Selection cleared.");
      }
      return;
    }
    if (key === "Escape" && keyboardAnchor) {
      event.preventDefault();
      setSelecting([]);
      setKeyboardAnchor(null);
      setAnnouncement("Selection cancelled.");
    }
  };

  if (!difficulty) {
    return (
      <SDiffScreen>
        <SDiffTitle>Word Search</SDiffTitle>
        <SDiffDesc>
          Find all hidden words — horizontal, vertical, and diagonal!
        </SDiffDesc>
        <SDiffButtons>
          {["Easy", "Medium", "Hard"].map((d) => (
            <SDiffBtn key={d} onClick={() => start(d)}>
              {d} ({GRID_SIZES[d]}×{GRID_SIZES[d]})
            </SDiffBtn>
          ))}
        </SDiffButtons>
      </SDiffScreen>
    );
  }

  const cellSize =
    difficulty === "Hard" ? 24 : difficulty === "Medium" ? 28 : 32;
  const cols = grid[0]?.length || 10;

  return (
    <SWrapper>
      <SLiveRegion role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </SLiveRegion>
      <SLayout>
        <SGridWrap>
          <SGrid
            role="grid"
            aria-label="Word search grid"
            aria-rowcount={grid.length}
            aria-colcount={cols}
            $cols={cols}
            $cell={cellSize}
            onMouseLeave={() => {
              if (mouseDown) {
                checkSelection(selecting);
                setSelecting([]);
                setMouseDown(false);
              }
            }}
          >
            {grid.map((row, r) => (
              <SRow key={`row-${r}`} role="row" aria-rowindex={r + 1} $cols={cols} $cell={cellSize}>
                {row.map((letter, c) => {
                  const highlighted = isHighlighted(r, c);
                  const cellFound = isFound(r, c);
                  const isCursor = cursor[0] === r && cursor[1] === c;
                  return (
                    <SCell
                      key={getCellKey(r, c)}
                      ref={(node) => {
                        cellRefs.current[getCellKey(r, c)] = node;
                      }}
                      role="gridcell"
                      tabIndex={isCursor ? 0 : -1}
                      aria-colindex={c + 1}
                      aria-selected={highlighted}
                      aria-label={`Row ${r + 1}, column ${c + 1}, ${letter}${cellFound ? ", found" : ""}`}
                      $size={cellSize}
                      $highlighted={highlighted}
                      $found={cellFound}
                      onFocus={() => setCursor([r, c])}
                      onKeyDown={(event) => handleKeyDown(event, r, c)}
                      onMouseDown={() => {
                        if (keyboardAnchor) setKeyboardAnchor(null);
                        setMouseDown(true);
                        setSelecting([[r, c]]);
                      }}
                      onMouseEnter={() => {
                        if (mouseDown) setSelecting((prev) => [...prev, [r, c]]);
                      }}
                      onMouseUp={() => {
                        checkSelection(selecting);
                        setSelecting([]);
                        setMouseDown(false);
                      }}
                    >
                      {letter}
                    </SCell>
                  );
                })}
              </SRow>
            ))}
          </SGrid>
        </SGridWrap>
        <SWordList>
          <SListTitle>WORDS</SListTitle>
          {words.map((w) => (
            <SWordItem key={w} $found={found.includes(w)}>
              {w}
            </SWordItem>
          ))}
        </SWordList>
      </SLayout>
    </SWrapper>
  );
}

const SLiveRegion = styled.div`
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
  position: relative;
`;
const SLayout = styled.div`
  display: flex;
  gap: ${theme.space[4]}px;
  align-items: flex-start;
  flex-wrap: wrap;
  justify-content: center;
`;
const SGridWrap = styled.div`
  overflow: auto;
  max-width: 90vw;
`;
const SGrid = styled.div`
  display: flex;
  flex-direction: column;
  gap: 2px;
  user-select: none;
`;
const SRow = styled.div`
  display: grid;
  grid-template-columns: repeat(${(p) => p.$cols}, ${(p) => p.$cell}px);
  gap: 2px;
`;
const SCell = styled.div`
  width: ${(p) => p.$size}px;
  height: ${(p) => p.$size}px;
  background: ${(p) =>
    p.$found
      ? theme.colors.success + "33"
      : p.$highlighted
        ? theme.colors.accent + "44"
        : "transparent"};
  border: 1px solid
    ${(p) =>
      p.$found ? theme.colors.success + "66" : theme.colors.border + "44"};
  border-radius: 2px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${theme.font.mono};
  font-size: ${(p) => (p.$size > 28 ? "0.85rem" : "0.7rem")};
  color: ${(p) => (p.$found ? theme.colors.success : theme.colors.text)};
  cursor: pointer;
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 1px;
    z-index: 1;
  }
`;
const SWordList = styled.div`
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[3]}px;
  min-width: 120px;
`;
const SListTitle = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.65rem;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.1em;
  margin-bottom: ${theme.space[2]}px;
`;
const SWordItem = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  color: ${(p) => (p.$found ? theme.colors.success : theme.colors.textMuted)};
  text-decoration: ${(p) => (p.$found ? "line-through" : "none")};
  padding: 2px 0;
`;

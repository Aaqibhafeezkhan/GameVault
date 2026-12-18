import { useState, useCallback, useEffect } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { WORD_BANK } from "../../utils/wordBank";
import { ADDITIONAL_GUESSES } from "./allowedGuesses.js";

const FIVE_LETTER_WORDS = [
  ...new Set(
    WORD_BANK.filter((w) => w.length === 5).map((w) => w.toUpperCase()),
  ),
];
const ALLOWED_GUESSES = new Set([...FIVE_LETTER_WORDS, ...ADDITIONAL_GUESSES]);
const MAX_GUESSES = 6;

function evaluateGuess(guess, target) {
  const result = Array(5).fill("absent");
  const targetArr = target.split("");
  const guessArr = guess.split("");
  const used = Array(5).fill(false);
  for (let i = 0; i < 5; i++) {
    if (guessArr[i] === targetArr[i]) {
      result[i] = "correct";
      used[i] = true;
    }
  }
  for (let i = 0; i < 5; i++) {
    if (result[i] !== "correct") {
      const idx = targetArr.findIndex((c, j) => c === guessArr[i] && !used[j]);
      if (idx !== -1) {
        result[i] = "present";
        used[idx] = true;
      }
    }
  }
  return result;
}

function formatGuessAnnouncement(word, result, guessNumber, target) {
  const letters = word
    .split("")
    .map((letter, i) => `${letter} ${result[i]}`)
    .join(", ");
  const summary = `Guess ${guessNumber} of ${MAX_GUESSES}: ${word}. ${letters}.`;
  if (word === target) {
    return `${summary} You won! ${MAX_GUESSES - guessNumber + 1} guesses left.`;
  }
  if (guessNumber >= MAX_GUESSES) {
    return `${summary} No guesses remaining. Game over. The word was ${target}.`;
  }
  const remaining = MAX_GUESSES - guessNumber;
  return `${summary} ${remaining} ${remaining === 1 ? "guess" : "guesses"} remaining.`;
}

const KEYBOARD_ROWS = [
  "QWERTYUIOP".split(""),
  "ASDFGHJKL".split(""),
  ["ENTER", ..."ZXCVBNM".split(""), "⌫"],
];

export default function Wordle() {
  const [target, setTarget] = useState("");
  const [guesses, setGuesses] = useState([]);
  const [current, setCurrent] = useState("");
  const [guessError, setGuessError] = useState("");
  const [announcement, setAnnouncement] = useState("");
  const [gameOver, setLocalGameOver] = useState(false);
  const [won, setWon] = useState(false);
  const [letterStates, setLetterStates] = useState({});
  const { setScore, setGameOver } = useGameShell();

  const newGame = useCallback(() => {
    const word =
      FIVE_LETTER_WORDS[Math.floor(Math.random() * FIVE_LETTER_WORDS.length)];
    setTarget(word);
    setGuesses([]);
    setCurrent("");
    setGuessError("");
    setAnnouncement("");
    setLocalGameOver(false);
    setWon(false);
    setLetterStates({});
    setScore(0);
    setGameOver(false);
  }, [setScore, setGameOver]);

  useEffect(() => {
    newGame();
  }, []); // eslint-disable-line

  const submitGuess = useCallback(() => {
    if (current.length !== 5 || gameOver) return;
    if (!ALLOWED_GUESSES.has(current)) {
      setGuessError("That word is not in the word list.");
      return;
    }
    setGuessError("");
    const result = evaluateGuess(current, target);
    const newGuesses = [...guesses, { word: current, result }];
    setGuesses(newGuesses);
    setAnnouncement(
      formatGuessAnnouncement(current, result, newGuesses.length, target),
    );
    setCurrent("");

    const newStates = { ...letterStates };
    for (let i = 0; i < 5; i++) {
      const l = current[i];
      const prev = newStates[l];
      if (
        result[i] === "correct" ||
        (result[i] === "present" && prev !== "correct") ||
        (!prev && result[i] === "absent")
      ) {
        newStates[l] = result[i];
      }
    }
    setLetterStates(newStates);

    if (current === target) {
      const pts = (MAX_GUESSES - newGuesses.length + 1) * 100;
      setScore(pts);
      setWon(true);
      setLocalGameOver(true);
      setGameOver(true);
    } else if (newGuesses.length >= MAX_GUESSES) {
      setLocalGameOver(true);
      setGameOver(true);
    }
  }, [current, target, guesses, gameOver, letterStates, setScore, setGameOver]);

  const appendLetter = useCallback(
    (l) => {
      if (gameOver) return;
      if (l === "⌫") {
        setGuessError("");
        setCurrent((c) => c.slice(0, -1));
        return;
      }
      if (l === "ENTER") {
        submitGuess();
        return;
      }
      if (current.length < 5) {
        setGuessError("");
        setCurrent((c) => c + l);
      }
    },
    [gameOver, current, submitGuess],
  );

  const handleBoardKey = (event) => {
    if (
      event.target !== event.currentTarget || event.defaultPrevented ||
      event.nativeEvent.isComposing || event.ctrlKey || event.metaKey || event.altKey
    ) return;

    const { key } = event;
    if (key !== "Enter" && key !== "Backspace" && !/^[a-zA-Z]$/.test(key)) return;
    event.preventDefault();
    // Keep gameplay letters such as P from also triggering the shell's shortcuts.
    event.stopPropagation();
    appendLetter(key === "Backspace" ? "⌫" : key.toUpperCase());
  };

  const STATE_COLORS = {
    correct: theme.colors.success,
    present: theme.colors.warning,
    absent: theme.colors.surfaceAlt,
    "": theme.colors.surface,
  };

  return (
    <SWrapper>
      <SBoard role="region" aria-label="Wordle board" tabIndex={0} onKeyDown={handleBoardKey}>
        {Array.from({ length: MAX_GUESSES }, (_, i) => {
          const guess = guesses[i];
          const isActive = i === guesses.length;
          const word = isActive ? current : guess ? guess.word : "";
          return (
            <SRow key={i}>
              {Array.from({ length: 5 }, (_, j) => {
                const state = guess ? guess.result[j] : "";
                return (
                  <STile key={j} $state={state} $filled={!!word[j] && !guess}>
                    {word[j] || ""}
                  </STile>
                );
              })}
            </SRow>
          );
        })}
      </SBoard>
      <div role="status">{guessError}</div>
      <SAnnouncement role="status" aria-live="polite" aria-atomic="true">
        {announcement}
      </SAnnouncement>
      {gameOver && (
        <SReveal $won={won}>
          {won
            ? `🎉 ${MAX_GUESSES - guesses.length + 1} guesses left`
            : `The word was: ${target}`}
        </SReveal>
      )}
      <SKeyboard>
        {KEYBOARD_ROWS.map((row, ri) => (
          <SKeyRow key={ri}>
            {row.map((k) => (
              <SKey
                key={k}
                $wide={k === "ENTER" || k === "⌫"}
                $state={letterStates[k]}
                onClick={() => appendLetter(k)}
              >
                {k}
              </SKey>
            ))}
          </SKeyRow>
        ))}
      </SKeyboard>
      <SNewBtn onClick={newGame}>New Word</SNewBtn>
    </SWrapper>
  );
}

const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[3]}px;
`;
const SBoard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 4px;
  }
`;
const SRow = styled.div`
  display: flex;
  gap: 4px;
`;
const STATE_BG = {
  correct: theme.colors.success + "88",
  present: theme.colors.warning + "88",
  absent: theme.colors.surfaceAlt,
  "": theme.colors.surface,
};
const STATE_BORDER = {
  correct: theme.colors.success,
  present: theme.colors.warning,
  absent: theme.colors.border,
  "": theme.colors.border,
};
const STile = styled.div`
  width: 54px;
  height: 54px;
  background: ${(p) => STATE_BG[p.$state] || theme.colors.surface};
  border: 2px solid
    ${(p) =>
      STATE_BORDER[p.$state] ||
      (p.$filled ? theme.colors.textMuted : theme.colors.border)};
  border-radius: ${theme.radius.sm};
  display: flex;
  align-items: center;
  justify-content: center;
  font-family: ${theme.font.display};
  font-size: 1.4rem;
  font-weight: 700;
  color: ${theme.colors.text};
  text-transform: uppercase;
  transition:
    background 200ms ease-out,
    border-color 200ms ease-out;
`;
const SAnnouncement = styled.div`
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0 0 0 0);
  clip-path: inset(50%);
  white-space: nowrap;
`;
const SReveal = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.9rem;
  color: ${(p) => (p.$won ? theme.colors.success : theme.colors.danger)};
`;
const SKeyboard = styled.div`
  display: flex;
  flex-direction: column;
  gap: 4px;
  align-items: center;
`;
const SKeyRow = styled.div`
  display: flex;
  gap: 4px;
`;
const KEY_BG = {
  correct: theme.colors.success,
  present: theme.colors.warning,
  absent: theme.colors.surfaceAlt,
};
const SKey = styled.button`
  min-width: ${(p) => (p.$wide ? "60px" : "36px")};
  height: 44px;
  background: ${(p) => KEY_BG[p.$state] || theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.sm};
  color: ${theme.colors.text};
  font-family: ${theme.font.mono};
  font-size: ${(p) => (p.$wide ? "0.6rem" : "0.8rem")};
  cursor: pointer;
  transition: background 200ms ease-out;
  &:hover {
    opacity: 0.8;
  }
`;
const SNewBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  cursor: pointer;
  transition: all 150ms ease-out;
  &:hover {
    border-color: ${theme.colors.accent};
    color: ${theme.colors.accent};
  }
`;

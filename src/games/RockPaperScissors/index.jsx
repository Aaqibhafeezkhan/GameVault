import { useState, useCallback } from "react";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useGameShell } from "../../components/GameShell/GameShell";
import { useGameTimeouts } from "../../hooks/useGameTimeouts";
import {
  OPTIONS,
  OUTCOMES,
  TOTAL_ROUNDS,
  REVEAL_DELAY_MS,
  createInitialMatchState,
  applyRound,
  getMatchOutcomeText,
} from "./rules";

const ICONS = {
  Rock: "🪨",
  Paper: "📄",
  Scissors: "✂️",
};

export default function RockPaperScissors() {
  const [match, setMatch] = useState(createInitialMatchState);
  const [pendingChoice, setPendingChoice] = useState(null);
  const { scheduleTimeout, cancelAllTimeouts } = useGameTimeouts();
  const { setScore, setGameOver, setStatusAnnouncement, paused } =
    useGameShell();

  const play = useCallback(
    (player) => {
      if (match.finished || pendingChoice !== null || paused) return;

      const cpu = OPTIONS[Math.floor(Math.random() * OPTIONS.length)];
      setPendingChoice(player);

      scheduleTimeout(() => {
        const next = applyRound(match, player, cpu);
        setPendingChoice(null);
        setMatch(next);
        setScore(next.playerScore);

        if (next.finished) {
          setStatusAnnouncement?.(getMatchOutcomeText(next.matchOutcome));
          setGameOver(true);
        }
      }, REVEAL_DELAY_MS);
    },
    [
      match,
      pendingChoice,
      paused,
      scheduleTimeout,
      setScore,
      setGameOver,
      setStatusAnnouncement,
    ],
  );

  const reset = useCallback(() => {
    cancelAllTimeouts();
    setPendingChoice(null);
    setMatch(createInitialMatchState());
    setScore(0);
    setGameOver(false);
  }, [cancelAllTimeouts, setScore, setGameOver]);

  const displayRound = match.finished
    ? match.roundsPlayed
    : Math.min(match.roundsPlayed + 1, TOTAL_ROUNDS);
  const isRevealing = pendingChoice !== null;
  const lastRound = match.lastRound;
  const matchSummary = getMatchOutcomeText(match.matchOutcome);

  return (
    <SWrapper>
      <STitle>Rock Paper Scissors</STitle>
      <SSubtitle>Best of {TOTAL_ROUNDS}</SSubtitle>
      <SScoreboard>
        <SScore>You: {match.playerScore}</SScore>
        <SRound>
          Round {displayRound} / {TOTAL_ROUNDS}
        </SRound>
        <STies>Ties: {match.ties}</STies>
        <SScore>CPU: {match.cpuScore}</SScore>
      </SScoreboard>

      <SResult
        role="status"
        aria-live="polite"
        aria-atomic="true"
        $res={isRevealing ? "revealing" : lastRound?.res}
      >
        {isRevealing ? (
          <>
            <SPlays>You: {ICONS[pendingChoice]} vs CPU: ❓</SPlays>
            <SResultText>Revealing computer choice...</SResultText>
          </>
        ) : lastRound ? (
          <>
            <SPlays>
              You: {ICONS[lastRound.player]} vs CPU: {ICONS[lastRound.cpu]}
            </SPlays>
            <SResultText>{lastRound.text}</SResultText>
            {matchSummary && <SMatchSummary>{matchSummary}</SMatchSummary>}
          </>
        ) : (
          <SResultText>Choose Rock, Paper, or Scissors to play.</SResultText>
        )}
      </SResult>

      <SOptions>
        {OPTIONS.map((opt) => (
          <SOptBtn
            key={opt}
            type="button"
            onClick={() => play(opt)}
            disabled={match.finished || isRevealing}
            title={`Beats: ${OUTCOMES[opt].beats}`}
          >
            <SOptIcon aria-hidden="true">{ICONS[opt]}</SOptIcon>
            <SOptLabel>{opt}</SOptLabel>
            <SOptBeats>Beats {OUTCOMES[opt].beats}</SOptBeats>
          </SOptBtn>
        ))}
      </SOptions>

      {match.finished && (
        <SResetBtn type="button" onClick={reset}>
          Play Again
        </SResetBtn>
      )}
    </SWrapper>
  );
}

const SWrapper = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[3]}px;
  width: 100%;
  max-width: 520px;
`;

const STitle = styled.h2`
  font-family: ${theme.font.display};
  font-size: 1.25rem;
  color: ${theme.colors.text};
  text-align: center;
`;

const SSubtitle = styled.p`
  font-family: ${theme.font.mono};
  font-size: 0.78rem;
  color: ${theme.colors.textMuted};
  margin: -${theme.space[2]}px 0 0;
`;

const SScoreboard = styled.div`
  display: flex;
  align-items: center;
  justify-content: center;
  flex-wrap: wrap;
  gap: ${theme.space[4]}px;
`;

const SScore = styled.div`
  font-family: ${theme.font.mono};
  font-size: 1.05rem;
  color: ${theme.colors.accent};
`;

const SRound = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  color: ${theme.colors.textMuted};
`;

const STies = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.8rem;
  color: ${theme.colors.textMuted};
`;

const SResult = styled.div`
  background: ${(p) =>
    p.$res === "win"
      ? theme.colors.success + "22"
      : p.$res === "lose"
        ? theme.colors.danger + "22"
        : theme.colors.surfaceAlt};
  border: 1px solid
    ${(p) =>
      p.$res === "win"
        ? theme.colors.success
        : p.$res === "lose"
          ? theme.colors.danger
          : theme.colors.border};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[3]}px ${theme.space[4]}px;
  text-align: center;
  width: min(320px, 100%);
  min-height: 76px;
  display: flex;
  flex-direction: column;
  justify-content: center;
`;

const SPlays = styled.div`
  font-family: ${theme.font.mono};
  font-size: 1rem;
  color: ${theme.colors.text};
`;

const SResultText = styled.div`
  font-family: ${theme.font.body};
  font-size: 0.88rem;
  color: ${theme.colors.textMuted};
  margin-top: 4px;
`;

const SMatchSummary = styled.div`
  font-family: ${theme.font.display};
  font-size: 0.95rem;
  font-weight: 700;
  color: ${theme.colors.text};
  margin-top: 6px;
`;

const SOptions = styled.div`
  display: flex;
  gap: ${theme.space[3]}px;
  flex-wrap: wrap;
  justify-content: center;
`;

const SOptBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  padding: ${theme.space[3]}px;
  min-width: 112px;
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 4px;
  cursor: pointer;
  transition:
    border-color 150ms ease-out,
    background 150ms ease-out;
  &:hover:not(:disabled) {
    border-color: ${theme.colors.accent};
    background: ${theme.colors.surfaceAlt};
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
  &:disabled {
    opacity: 0.5;
    cursor: default;
  }
  @media (prefers-reduced-motion: reduce) {
    transition: none;
  }
`;

const SOptIcon = styled.div`
  font-size: 2rem;
`;

const SOptLabel = styled.div`
  font-family: ${theme.font.display};
  font-size: 0.9rem;
  color: ${theme.colors.text};
`;

const SOptBeats = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.65rem;
  color: ${theme.colors.textMuted};
`;

const SResetBtn = styled.button`
  background: transparent;
  border: 1px solid ${theme.colors.accent};
  color: ${theme.colors.accent};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[5]}px;
  font-family: ${theme.font.mono};
  font-size: 0.85rem;
  cursor: pointer;
  &:hover {
    background: ${theme.colors.accent};
    color: #fff;
  }
  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;

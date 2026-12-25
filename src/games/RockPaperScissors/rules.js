export const OPTIONS = Object.freeze(["Rock", "Paper", "Scissors"]);
export const TOTAL_ROUNDS = 5;
export const REVEAL_DELAY_MS = 450;

export const OUTCOMES = Object.freeze({
  Rock: Object.freeze({ beats: "Scissors", how: "crushes" }),
  Paper: Object.freeze({ beats: "Rock", how: "covers" }),
  Scissors: Object.freeze({ beats: "Paper", how: "cuts" }),
});

export function getRoundResult(player, computer) {
  if (!Object.hasOwn(OUTCOMES, player)) {
    throw new RangeError(`Invalid player choice: ${player}`);
  }
  if (!Object.hasOwn(OUTCOMES, computer)) {
    throw new RangeError(`Invalid computer choice: ${computer}`);
  }
  if (player === computer) return "tie";
  if (OUTCOMES[player].beats === computer) return "win";
  return "lose";
}

export function getOutcomeText(player, computer) {
  const result = getRoundResult(player, computer);
  if (result === "tie") return "It's a tie!";
  if (result === "win") {
    return `${player} ${OUTCOMES[player].how} ${computer}`;
  }
  return `${computer} ${OUTCOMES[computer].how} ${player}`;
}

export function getMatchOutcome(
  playerScore,
  cpuScore,
  roundsPlayed,
  totalRounds = TOTAL_ROUNDS,
) {
  const remainingRounds = Math.max(0, totalRounds - roundsPlayed);
  const playerClinched = playerScore > cpuScore + remainingRounds;
  const cpuClinched = cpuScore > playerScore + remainingRounds;

  if (!playerClinched && !cpuClinched && roundsPlayed < totalRounds) {
    return null;
  }
  if (playerScore > cpuScore) return "win";
  if (cpuScore > playerScore) return "lose";
  return "tie";
}

export function getMatchOutcomeText(matchOutcome) {
  if (matchOutcome === "win") return "You win the match!";
  if (matchOutcome === "lose") return "CPU wins the match!";
  if (matchOutcome === "tie") return "Match ended in a tie!";
  return "";
}

export function createInitialMatchState() {
  return {
    playerScore: 0,
    cpuScore: 0,
    ties: 0,
    roundsPlayed: 0,
    lastRound: null,
    matchOutcome: null,
    finished: false,
  };
}

export function applyRound(state, player, computer, totalRounds = TOTAL_ROUNDS) {
  if (state.finished) return state;

  const res = getRoundResult(player, computer);
  const text = getOutcomeText(player, computer);
  const playerScore = state.playerScore + (res === "win" ? 1 : 0);
  const cpuScore = state.cpuScore + (res === "lose" ? 1 : 0);
  const ties = state.ties + (res === "tie" ? 1 : 0);
  const roundsPlayed = state.roundsPlayed + 1;
  const matchOutcome = getMatchOutcome(
    playerScore,
    cpuScore,
    roundsPlayed,
    totalRounds,
  );

  return {
    playerScore,
    cpuScore,
    ties,
    roundsPlayed,
    lastRound: { player, cpu: computer, res, text },
    matchOutcome,
    finished: matchOutcome !== null,
  };
}

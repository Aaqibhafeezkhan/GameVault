import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { gamesData } from "../src/data/gamesData.js";
import {
  OPTIONS,
  TOTAL_ROUNDS,
  REVEAL_DELAY_MS,
  getRoundResult,
  getOutcomeText,
  getMatchOutcome,
  createInitialMatchState,
  applyRound,
} from "../src/games/RockPaperScissors/rules.js";

function collectText(node) {
  if (node == null || typeof node === "boolean") return "";
  if (typeof node === "string" || typeof node === "number") return String(node);
  if (Array.isArray(node)) return node.map(collectText).join("");
  return collectText(node.children);
}

test("route-to-component mapping keeps classic Rock Paper Scissors separate from RPS Lizard Spock", async () => {
  const source = await readFile(new URL("../src/App.jsx", import.meta.url), "utf8");
  const block = source.match(/const GameComponents = \{([\s\S]*?)\n\};/);
  assert.ok(block, "GameComponents registry must exist");

  const classicEntry = block[1].match(/"rock-paper-scissors"\s*:\s*lazy\(\(\)\s*=>\s*import\("([^"]+)"\)\)/);
  const lizardSpockEntry = block[1].match(/"rps-lizard-spock"\s*:\s*lazy\(\(\)\s*=>\s*import\("([^"]+)"\)\)/);

  assert.ok(classicEntry, "rock-paper-scissors route must be registered");
  assert.ok(lizardSpockEntry, "rps-lizard-spock route must be registered");
  assert.equal(classicEntry[1], "./games/RockPaperScissors");
  assert.equal(lizardSpockEntry[1], "./games/RPSLizardSpock");
  assert.notEqual(classicEntry[1], lizardSpockEntry[1]);

  const classicCatalog = gamesData.find((game) => game.slug === "rock-paper-scissors");
  const variantCatalog = gamesData.find((game) => game.slug === "rps-lizard-spock");
  assert.equal(classicCatalog?.title, "Rock Paper Scissors");
  assert.equal(variantCatalog?.title, "RPS Lizard Spock");
});

test("classic Rock Paper Scissors matchup rules resolve all nine pairings correctly", () => {
  assert.deepEqual(OPTIONS, ["Rock", "Paper", "Scissors"]);
  assert.equal(TOTAL_ROUNDS, 5);

  const cases = [
    ["Rock", "Scissors", "win", "Rock crushes Scissors"],
    ["Paper", "Rock", "win", "Paper covers Rock"],
    ["Scissors", "Paper", "win", "Scissors cuts Paper"],
    ["Scissors", "Rock", "lose", "Rock crushes Scissors"],
    ["Rock", "Paper", "lose", "Paper covers Rock"],
    ["Paper", "Scissors", "lose", "Scissors cuts Paper"],
    ["Rock", "Rock", "tie", "It's a tie!"],
    ["Paper", "Paper", "tie", "It's a tie!"],
    ["Scissors", "Scissors", "tie", "It's a tie!"],
  ];

  for (const [player, cpu, expectedResult, expectedText] of cases) {
    assert.equal(getRoundResult(player, cpu), expectedResult, `${player} vs ${cpu}`);
    assert.equal(getOutcomeText(player, cpu), expectedText, `${player} vs ${cpu} text`);
  }

  assert.throws(() => getRoundResult("Lizard", "Rock"), RangeError);
  assert.throws(() => getRoundResult("Rock", "Spock"), RangeError);
});

test("best-of-five match rules handle clinches, full 5-round finishes, and ties", () => {
  // 3-0 sweep clinches in 3 rounds
  let state = createInitialMatchState();
  for (let i = 0; i < 2; i++) {
    state = applyRound(state, "Rock", "Scissors");
    assert.equal(state.finished, false);
    assert.equal(state.matchOutcome, null);
  }
  state = applyRound(state, "Rock", "Scissors");
  assert.equal(state.roundsPlayed, 3);
  assert.equal(state.playerScore, 3);
  assert.equal(state.cpuScore, 0);
  assert.equal(state.finished, true);
  assert.equal(state.matchOutcome, "win");

  // Playing after match completion is a no-op
  assert.strictEqual(applyRound(state, "Paper", "Scissors"), state);

  // 0-3 sweep clinches loss in 3 rounds
  let lossState = createInitialMatchState();
  for (let i = 0; i < 3; i++) {
    lossState = applyRound(lossState, "Rock", "Paper");
  }
  assert.equal(lossState.roundsPlayed, 3);
  assert.equal(lossState.finished, true);
  assert.equal(lossState.matchOutcome, "lose");

  // 3-1 clinches on round 4
  let fourRoundWin = createInitialMatchState();
  fourRoundWin = applyRound(fourRoundWin, "Rock", "Scissors"); // 1-0
  fourRoundWin = applyRound(fourRoundWin, "Rock", "Paper");    // 1-1
  fourRoundWin = applyRound(fourRoundWin, "Paper", "Rock");    // 2-1
  assert.equal(fourRoundWin.finished, false);
  fourRoundWin = applyRound(fourRoundWin, "Scissors", "Paper");// 3-1
  assert.equal(fourRoundWin.roundsPlayed, 4);
  assert.equal(fourRoundWin.finished, true);
  assert.equal(fourRoundWin.matchOutcome, "win");

  // 2-2 goes to a 5th deciding round
  let fiveRound = createInitialMatchState();
  fiveRound = applyRound(fiveRound, "Rock", "Scissors"); // 1-0
  fiveRound = applyRound(fiveRound, "Rock", "Paper");    // 1-1
  fiveRound = applyRound(fiveRound, "Paper", "Rock");    // 2-1
  fiveRound = applyRound(fiveRound, "Scissors", "Rock"); // 2-2
  assert.equal(fiveRound.roundsPlayed, 4);
  assert.equal(fiveRound.finished, false);
  const fiveRoundWin = applyRound(fiveRound, "Scissors", "Paper"); // 3-2
  assert.equal(fiveRoundWin.roundsPlayed, 5);
  assert.equal(fiveRoundWin.finished, true);
  assert.equal(fiveRoundWin.matchOutcome, "win");
  const fiveRoundTie = applyRound(fiveRound, "Rock", "Rock"); // 2-2 with 1 tie
  assert.equal(fiveRoundTie.roundsPlayed, 5);
  assert.equal(fiveRoundTie.ties, 1);
  assert.equal(fiveRoundTie.finished, true);
  assert.equal(fiveRoundTie.matchOutcome, "tie");

  // 5 ties ends in a match tie on round 5
  let allTies = createInitialMatchState();
  for (let i = 0; i < 4; i++) {
    allTies = applyRound(allTies, "Paper", "Paper");
    assert.equal(allTies.finished, false);
  }
  allTies = applyRound(allTies, "Paper", "Paper");
  assert.equal(allTies.roundsPlayed, 5);
  assert.equal(allTies.ties, 5);
  assert.equal(allTies.finished, true);
  assert.equal(allTies.matchOutcome, "tie");

  // 2-0 with 2 ties clinches on round 4; 2-1 with 1 tie plays round 5
  assert.equal(getMatchOutcome(2, 0, 4, 5), "win");
  assert.equal(getMatchOutcome(2, 1, 4, 5), null);
});

test("classic RockPaperScissors and RPSLizardSpock components render their own options and match lengths", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "test-game-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx")) {
          return `
            export const shell = {
              setScore() {},
              setGameOver() {},
              setStatusAnnouncement() {},
              paused: false,
            };
            export const useGameShell = () => shell;
          `;
        }
      },
    }],
  });
  t.after(() => server.close());

  const { default: RockPaperScissors } = await server.ssrLoadModule("/src/games/RockPaperScissors/index.jsx");
  const { default: RPSLizardSpock } = await server.ssrLoadModule("/src/games/RPSLizardSpock/index.jsx");
  const { shell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");

  await t.test("classic RockPaperScissors renders 3 choices, applies reveal delay, and ends best-of-5 on clinch", (t) => {
    const score = t.mock.method(shell, "setScore");
    const gameOver = t.mock.method(shell, "setGameOver");
    const announce = t.mock.method(shell, "setStatusAnnouncement");
    // Math.random -> 0.9 picks OPTIONS[2] === "Scissors"
    t.mock.method(Math, "random", () => 0.9);

    const pendingTimers = new Map();
    const { setTimeout: realSetTimeout, clearTimeout: realClearTimeout } = globalThis;
    t.mock.method(globalThis, "setTimeout", (cb, delay, ...args) => {
      if (delay !== REVEAL_DELAY_MS) return realSetTimeout(cb, delay, ...args);
      const handle = {};
      pendingTimers.set(handle, () => cb(...args));
      return handle;
    });
    t.mock.method(globalThis, "clearTimeout", (handle) => {
      if (pendingTimers.has(handle)) pendingTimers.delete(handle);
      else realClearTimeout(handle);
    });

    let tree;
    t.after(() => {
      if (tree) act(() => tree.unmount());
    });

    act(() => {
      tree = create(createElement(RockPaperScissors));
    });

    const fullText = () => collectText(tree.toJSON());
    const buttons = () => tree.root.findAllByType("button");
    const optionButtons = () => buttons().filter((btn) =>
      typeof btn.props.title === "string" && btn.props.title.startsWith("Beats:"),
    );
    const findOption = (name) => optionButtons().find((btn) =>
      collectText(btn).includes(name),
    );
    const flushReveal = () => {
      assert.equal(pendingTimers.size, 1, "expected one pending reveal timeout");
      const [[handle, run]] = [...pendingTimers];
      pendingTimers.delete(handle);
      act(() => run());
    };

    assert.match(fullText(), /Rock Paper Scissors/);
    assert.doesNotMatch(fullText(), /Lizard|Spock/);
    assert.match(fullText(), /Round 1 \/ 5/);
    assert.equal(optionButtons().length, 3);
    assert.ok(findOption("Rock"));
    assert.ok(findOption("Paper"));
    assert.ok(findOption("Scissors"));

    // Round 1: click Rock, verify reveal lock prevents extra clicks
    act(() => findOption("Rock").props.onClick());
    assert.equal(pendingTimers.size, 1);
    assert.equal(optionButtons().every((btn) => btn.props.disabled), true);
    act(() => findOption("Paper").props.onClick());
    assert.equal(pendingTimers.size, 1);

    flushReveal();
    assert.equal(score.mock.calls.at(-1).arguments[0], 1);
    assert.match(fullText(), /Rock crushes Scissors/);
    assert.match(fullText(), /Round 2 \/ 5/);

    // Rounds 2 & 3: Rock beats Scissors again -> 3-0 clinch in 3 rounds
    act(() => findOption("Rock").props.onClick());
    flushReveal();
    assert.equal(gameOver.mock.callCount(), 0);

    act(() => findOption("Rock").props.onClick());
    flushReveal();
    assert.equal(score.mock.calls.at(-1).arguments[0], 3);
    assert.equal(gameOver.mock.calls.at(-1).arguments[0], true);
    assert.equal(announce.mock.calls.at(-1).arguments[0], "You win the match!");
    assert.match(fullText(), /Round 3 \/ 5/);
    assert.match(fullText(), /You win the match!/);
    assert.equal(optionButtons().every((btn) => btn.props.disabled), true);

    // Play Again resets state and clears gameOver
    const playAgain = buttons().find((btn) => btn.props.children === "Play Again");
    assert.ok(playAgain, "Play Again button should appear after match ends");
    act(() => playAgain.props.onClick());
    assert.equal(score.mock.calls.at(-1).arguments[0], 0);
    assert.equal(gameOver.mock.calls.at(-1).arguments[0], false);
    assert.match(fullText(), /Round 1 \/ 5/);

    // Unmounting mid-reveal cancels the pending reveal timer
    act(() => findOption("Rock").props.onClick());
    assert.equal(pendingTimers.size, 1);
    act(() => tree.unmount());
    tree = null;
    assert.equal(pendingTimers.size, 0);
  });

  await t.test("RPSLizardSpock keeps 5 options and 7-round match length", (t) => {
    const gameOver = t.mock.method(shell, "setGameOver");
    t.mock.method(Math, "random", () => 0);

    let tree;
    t.after(() => {
      if (tree) act(() => tree.unmount());
    });

    act(() => {
      tree = create(createElement(RPSLizardSpock));
    });

    const fullText = () => collectText(tree.toJSON());
    const optionButtons = () => tree.root.findAllByType("button").filter((btn) =>
      typeof btn.props.title === "string" && btn.props.title.startsWith("Beats:"),
    );

    assert.match(fullText(), /Rock Paper Scissors Lizard Spock/);
    assert.match(fullText(), /Round 1 \/ 7/);
    assert.equal(optionButtons().length, 5);
    for (const choice of ["Rock", "Paper", "Scissors", "Lizard", "Spock"]) {
      assert.ok(optionButtons().some((btn) => collectText(btn).includes(choice)), `missing ${choice}`);
    }

    // Play 6 rounds: should not finish yet
    for (let i = 0; i < 6; i++) {
      act(() => optionButtons()[0].props.onClick());
    }
    assert.equal(gameOver.mock.callCount(), 0);
    assert.match(fullText(), /Round 7 \/ 7/);

    // 7th round finishes the match
    act(() => optionButtons()[0].props.onClick());
    assert.equal(gameOver.mock.calls.at(-1).arguments[0], true);
  });
});

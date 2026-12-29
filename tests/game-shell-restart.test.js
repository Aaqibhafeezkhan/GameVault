import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("GameShell can restart a completed Wordle round without leaving its route", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { default: GameShell, useGameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Wordle } = await server.ssrLoadModule("/src/games/Wordle/index.jsx");
  const { WORD_BANK } = await server.ssrLoadModule("/src/utils/wordBank.js");
  const target = WORD_BANK.find((word) => word.length === 5).toUpperCase();
  let shell;
  let pathname;
  function Probe() {
    shell = useGameShell();
    pathname = useLocation().pathname;
    return createElement(Wordle);
  }

  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const random = Math.random;
  const document = new EventTarget();
  const window = new EventTarget();
  const stored = new Map();
  window.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, val) => stored.set(key, val) };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  Math.random = () => 0;
  let tree;
  try {
    act(() => {
      tree = create(createElement(MemoryRouter, {
        initialEntries: ["/game/wordle"],
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(GameShell, { title: "Wordle" }, createElement(Probe))));
    });
    const press = (label) => {
      const button = tree.root.findAllByType("button").find((node) =>
        node.props["aria-label"] === label || node.props.children === label);
      assert.ok(button, `missing ${label} button`);
      act(() => button.props.onClick());
    };
    const winRound = () => {
      for (const letter of target) press(letter);
      press("ENTER");
      assert.equal(shell.gameOver, true);
      assert.equal(shell.score, 600);
    };

    winRound();
    press("Play Again");
    assert.equal(shell.gameOver, false);
    assert.equal(shell.paused, false);
    assert.equal(shell.score, 0);
    assert.equal(shell.best, 600);
    assert.equal(pathname, "/game/wordle");

    winRound();
    press("Play Again");
    press(target[0] === "Q" ? "Z" : "Q");
    press("Restart game");
    assert.equal(pathname, "/game/wordle");
    winRound();
  } finally {
    if (tree) act(() => tree.unmount());
    Math.random = random;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

for (const { game, difficulty, cards, delays = [], prepare, activeInterval = false, restart = "Restart game" } of [
  { game: "SimonSays", difficulty: "Easy", delays: [500, 900, 1100] },
  { game: "MemoryGame", difficulty: "Easy — 4×4", cards: [0, 1], delays: [400] },
  { game: "MemoryGame", difficulty: "Easy — 4×4", cards: [0, 2], delays: [1000] },
  { game: "Checkers", cards: [40, 33], delays: [600] },
  { game: "Connect4", delays: [400], prepare: ({ press }) => press("▼") },
  { game: "Connect4", delays: [400], prepare: ({ press }) => press("▼"), restart: "vs Human" },
  { game: "Match3", delays: [200], prepare: ({ press }) => {
    press("Green gem, row 1, column 2");
    press("Yellow gem, row 1, column 3");
  } },
  { game: "NumberSequence", difficulty: "Easy", delays: [1800], prepare: ({ type, press }) => { type("1"); press("Guess"); } },
  { game: "SpellingBee", difficulty: "Start", delays: [1500], prepare: ({ press, type }) => { press("Hide and Spell"); type("test"); press("Submit"); } },
  { game: "QuizGame", difficulty: "Easy", delays: [1200], prepare: ({ option }) => option(0) },
  { game: "MathChallenge", difficulty: /^Easy /, delays: [1000], prepare: ({ type, press }) => { type("1"); press("OK"); } },
  { game: "TriviaQuiz", difficulty: "All", delays: [1300], prepare: ({ option }) => option(0) },
  { game: "WordScramble", difficulty: /^Easy /, activeInterval: true },
  { game: "ColorMatch", difficulty: "Easy", activeInterval: true },
  { game: "WordScramble", difficulty: /^Easy /, delays: [1000], prepare: ({ press }) => press("Skip") },
  { game: "WordScramble", difficulty: /^Easy /, delays: [1200], prepare: ({ type, press }) => { type("test"); press("Go"); } },
  { game: "SimonColor", difficulty: "Start", delays: [600] },
  { game: "SimonColor", difficulty: "Start", delays: [500], prepare: ({ advance }) => advance(600) },
  { game: "ReactionTest", delays: [800], prepare: ({ press, advance }) => {
    press("Reaction test ready. Activate to start.");
    advance(2500);
    press("React now!");
  } },
  { game: "ColorMatch", difficulty: "Easy", delays: [700], prepare: ({ tiles }) => act(() => tiles()[0].props.onClick()) },
  { game: "ReactionTest", delays: [500], prepare: ({ press }) => { press("Reaction test ready. Activate to start."); press("Round 1 of 5. Wait for the signal."); } },
]) {
  const timing = activeInterval ? "active countdown" : `${delays.join(", ")} ms`;
  test(`GameShell restart cancels pending ${game} timers (${timing}, ${restart})`, async (t) => {
    const server = await createServer({
      server: { middlewareMode: true, hmr: false },
      appType: "custom",
      ssr: { noExternal: ["styled-components"] },
    });
    t.after(() => server.close());
    const { default: GameShell, useGameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
    const { default: Game } = await server.ssrLoadModule(`/src/games/${game}/index.jsx`);
    let shell;
    let tonesStarted = 0;
    function Probe() {
      shell = useGameShell();
      return createElement(Game);
    }

    const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
    const window = new EventTarget();
    window.localStorage = { getItem: () => null, setItem: () => {} };
    window.AudioContext = class {
      createOscillator() {
        return { connect() {}, frequency: { setValueAtTime() {} }, start() { tonesStarted++; }, stop() {} };
      }
      createGain() {
        return { connect() {}, gain: { setValueAtTime() {}, exponentialRampToValueAtTime() {} } };
      }
    };
    Object.assign(globalThis, { window, document: new EventTarget(), HTMLElement: class {} });
    // The memory deck chooses the last remaining index, keeping pairs adjacent.
    t.mock.method(Math, "random", () => game === "MemoryGame" ? 1 - Number.EPSILON : 0.5);
    const timers = new Map();
    t.mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
      const handle = {};
      timers.set(handle, { delay, run: () => callback(...args) });
      return handle;
    });
    t.mock.method(globalThis, "clearTimeout", (handle) => timers.delete(handle));
    const intervals = new Set();
    t.mock.method(globalThis, "setInterval", () => {
      const handle = {};
      intervals.add(handle);
      return handle;
    });
    const clearIntervalMock = t.mock.method(globalThis, "clearInterval", (handle) => intervals.delete(handle));

    let tree;
    try {
      act(() => {
        tree = create(createElement(MemoryRouter, {
          future: { v7_startTransition: true, v7_relativeSplatPath: true },
        }, createElement(GameShell, { title: game }, createElement(Probe))));
      });
      const buttons = () => tree.root.findAllByType("button");
      const button = (label) => buttons().find((node) => {
        const text = [node.props.children].flat(Infinity).join("");
        return label instanceof RegExp ? label.test(text) : node.props["aria-label"] === label || text === label;
      });
      const press = (label) => act(() => {
        const target = button(label);
        assert.ok(target, `missing button ${label}`);
        target.props.onClick();
      });
      const type = (value) => act(() => tree.root.findAllByType("input")
        .find((node) => node.props.placeholder).props.onChange({ target: { value } }));
      const tiles = () => tree.root.findAllByType("div").filter((node) => typeof node.props.onClick === "function");
      const option = (index) => act(() => buttons()
        .filter((node) => !node.props["aria-label"])[index].props.onClick());
      const advance = (delay) => {
        const next = [...timers].find(([, timer]) => timer.delay === delay);
        assert.ok(next, `missing ${delay} ms timer`);
        const [handle, timer] = next;
        timers.delete(handle);
        act(() => timer.run());
      };
      if (difficulty) press(difficulty);
      if (prepare) prepare({ press, type, tiles, option, advance });
      if (cards) {
        const cardButtons = buttons()
          .filter((node) => node.props["aria-label"]?.startsWith("Card "));
        const targets = cardButtons.length ? cardButtons : tiles();
        for (const index of cards) act(() => targets[index].props.onClick());
      }
      const pending = [...timers].filter(([, timer]) => delays.includes(timer.delay));
      assert.deepEqual(pending.map(([, timer]) => timer.delay), delays, "round really scheduled the callbacks");

      const [previousInterval] = intervals;
      if (activeInterval) assert.equal(intervals.size, 1, "the round starts exactly one countdown");

      press(restart);
      if (activeInterval) {
        assert.ok(clearIntervalMock.mock.calls.some(({ arguments: [cleared] }) => cleared === previousInterval),
          "restart clears the exact interval from the old round");
        assert.equal(intervals.size, 0, "no countdown remains on the difficulty screen");
        press(difficulty);
        assert.equal(intervals.size, 1, "starting the next round leaves exactly one live countdown");
        assert.ok(!intervals.has(previousInterval), "the next round owns a different interval");
        press(restart);
        assert.equal(intervals.size, 0, "restarting again clears the new countdown too");
      }
      if (difficulty) assert.ok(button(difficulty), "restart returned to the difficulty picker");
      else assert.equal(shell.score, 0, "restart reset the board and score");
      act(() => {
        for (const [handle, timer] of pending) if (timers.delete(handle)) timer.run();
      });
      assert.equal(tonesStarted, 0);
      assert.equal(shell.score, 0);
      assert.equal(shell.gameOver, false);
      assert.ok(pending.every(([handle]) =>
        globalThis.clearTimeout.mock.calls.some(({ arguments: [cleared] }) => cleared === handle)),
      "old-round callbacks were canceled rather than allowed to run on the unmounted game");
    } finally {
      if (tree) act(() => tree.unmount());
      t.mock.restoreAll();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      }
    }
  });
}

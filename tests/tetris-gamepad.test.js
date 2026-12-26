import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";
import { createGamepadReader, REPEAT_DELAY_MS, REPEAT_INTERVAL_MS, STICK_DEAD_ZONE } from "../src/games/Tetris/gamepad.js";

function gamepad({ pressed = [], axes = [0, 0, 0, 0], ...rest } = {}) {
  const buttons = Array.from({ length: 17 }, (_, index) => ({ pressed: pressed.includes(index), value: 0 }));
  return { index: 0, connected: true, mapping: "standard", buttons, axes, ...rest };
}

function reader() {
  let pads = [];
  const read = createGamepadReader(() => pads);
  return { read, plug: (...next) => { pads = next; } };
}

test("buttons and the D-pad give the matching Tetris keys", () => {
  for (const [button, key] of [[14, "ArrowLeft"], [15, "ArrowRight"], [13, "ArrowDown"], [0, "ArrowUp"], [2, " "], [3, "h"]]) {
    const { read, plug } = reader();
    plug(gamepad({ pressed: [button] }));
    assert.deepEqual(read(0), [key]);
  }
  const { read, plug } = reader();
  plug(gamepad({ pressed: [1, 4, 5, 8, 9, 12, 16] }));
  assert.deepEqual(read(0), [], "other buttons do nothing");
});

test("the left stick moves the piece only outside its dead zone", () => {
  for (const [axes, keys] of [
    [[-1, 0], ["ArrowLeft"]], [[1, 0], ["ArrowRight"]], [[0, 1], ["ArrowDown"]], [[0, -1], []],
    [[STICK_DEAD_ZONE, 0], []], [[-STICK_DEAD_ZONE, 0], []], [[0, STICK_DEAD_ZONE], []], [[STICK_DEAD_ZONE + 0.01, 0], ["ArrowRight"]],
    [[0.9, 0.7], ["ArrowRight"]], [[0.6, 0.8], ["ArrowDown"]], [[], []],
  ]) {
    const { read, plug } = reader();
    plug(gamepad({ axes }));
    assert.deepEqual(read(0), keys, JSON.stringify(axes));
  }
});

test("held movement repeats after a delay, other buttons act once", () => {
  const { read, plug } = reader();
  plug(gamepad({ pressed: [14, 0, 2, 3] }));
  assert.deepEqual(read(0), ["ArrowUp", " ", "h", "ArrowLeft"]);
  assert.deepEqual(read(REPEAT_DELAY_MS - 1), []);
  assert.deepEqual(read(REPEAT_DELAY_MS), ["ArrowLeft"]);
  assert.deepEqual(read(REPEAT_DELAY_MS + REPEAT_INTERVAL_MS - 1), []);
  assert.deepEqual(read(REPEAT_DELAY_MS + REPEAT_INTERVAL_MS), ["ArrowLeft"]);
  plug(gamepad());
  assert.deepEqual(read(1000), []);
  plug(gamepad({ pressed: [0] }));
  assert.deepEqual(read(1001), ["ArrowUp"], "a new press acts again");
});

test("no controller, a disconnect and a reconnect are safe", () => {
  const { read, plug } = reader();
  assert.deepEqual(read(0), []);
  plug(null, gamepad({ index: 1, pressed: [14] }), null);
  assert.deepEqual(read(1), ["ArrowLeft"]);
  plug(null, null, null);
  assert.deepEqual(read(500), []);
  plug(null, gamepad({ index: 1, pressed: [14], connected: false }));
  assert.deepEqual(read(501), []);
  plug(null, gamepad({ index: 1, pressed: [14] }));
  assert.deepEqual(read(502), ["ArrowLeft"]);
  plug(gamepad({ mapping: "" , pressed: [14] }));
  assert.deepEqual(read(503), [], "an unknown layout is not guessed");
  assert.deepEqual(createGamepadReader(() => [])(0), []);
});

test("what is held while the game is paused has to be released first", () => {
  const { read, plug } = reader();
  plug(gamepad({ pressed: [0, 14] }));
  assert.deepEqual(read(0, false), []);
  assert.deepEqual(read(1000), []);
  plug(gamepad());
  read(1001);
  plug(gamepad({ pressed: [0, 14] }));
  assert.deepEqual(read(1002), ["ArrowUp", "ArrowLeft"]);
});

test("Tetris follows the controller, but not while it is paused, hidden or unmounted", async (context) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", ssr: { noExternal: ["styled-components"] } });
  context.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Tetris } = await server.ssrLoadModule("/src/games/Tetris/index.jsx");

  const document = Object.assign(new EventTarget(), { hidden: false });
  let drawFrame = null;
  const window = Object.assign(new EventTarget(), {
    document,
    requestAnimationFrame: (callback) => { drawFrame = callback; return 1; },
    cancelAnimationFrame: () => { drawFrame = null; },
  });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  let pad = null;
  let polls = 0;
  Object.defineProperty(globalThis.navigator, "getGamepads", { configurable: true, value: () => { polls += 1; return [pad]; } });
  let tree;
  context.after(() => {
    delete globalThis.navigator.getGamepads;
    try { act(() => tree?.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });
  let draws = [];
  const canvas = { fillRect(...args) { draws.push([this.fillStyle, ...args]); }, strokeRect() {}, fillText() {} };
  let timestamp = 0;
  function board(state) {
    pad = state && gamepad(state);
    draws = [];
    act(() => drawFrame(timestamp += 16));
    return draws;
  }
  act(() => {
    tree = create(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
      React.createElement(GameShell, { title: "Tetris" }, React.createElement(Tetris))),
      { createNodeMock: (node) => node.type === "canvas" ? { getContext: () => canvas } : null });
  });
  const press = (key) => act(() => window.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key })));

  const start = board(null);
  const left = board({ pressed: [14] });
  assert.notDeepEqual(left, start);
  board({});
  assert.deepEqual(board({ pressed: [15] }), start, "right undoes left");
  board({});
  press("ArrowLeft");
  assert.deepEqual(board({}), left, "the keyboard still works");

  press("p");
  for (const button of [15, 0, 2, 3]) {
    assert.deepEqual(board({ pressed: [button] }), left);
    board({});
  }
  const resume = tree.root.findAllByType("button").find((button) => button.children.includes("Resume Game"));
  act(() => resume.props.onClick());
  assert.deepEqual(board({ pressed: [15] }), start);

  document.hidden = true;
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  assert.equal(drawFrame, null, "nothing polls while the page is hidden");
  document.hidden = false;
  act(() => document.dispatchEvent(new Event("visibilitychange")));
  const before = polls;
  board({});
  assert.equal(polls, before + 1);
  act(() => tree.unmount());
  tree = null;
  assert.equal(drawFrame, null, "nothing polls after unmount");
});

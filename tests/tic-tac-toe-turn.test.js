import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function startGame(t) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: TicTacToe } = await server.ssrLoadModule("/src/games/TicTacToe/index.jsx");

  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const window = new EventTarget();
  window.localStorage = { getItem: () => null, setItem: () => {} };
  Object.assign(globalThis, { window, document: new EventTarget(), HTMLElement: class {} });

  let tree;
  t.after(async () => {
    try {
      if (tree) act(() => tree.unmount());
    } finally {
      t.mock.restoreAll();
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      }
      await server.close();
    }
  });

  const pending = new Set();
  const callbacks = [];
  const { setTimeout, clearTimeout } = globalThis;
  t.mock.method(globalThis, "setTimeout", (callback, delay, ...args) => {
    if (delay !== 300) return setTimeout(callback, delay, ...args);
    const run = () => {
      pending.delete(run);
      callback(...args);
    };
    pending.add(run);
    callbacks.push(run);
    return run;
  });
  t.mock.method(globalThis, "clearTimeout", (handle) => {
    if (callbacks.includes(handle)) pending.delete(handle);
    else clearTimeout(handle);
  });
  act(() => {
    tree = create(createElement(MemoryRouter, {
      future: { v7_startTransition: true, v7_relativeSplatPath: true },
    }, createElement(GameShell, { title: "Tic Tac Toe" }, createElement(TicTacToe))));
  });

  const buttons = () => tree.root.findAllByType("button");
  const cells = () => buttons().filter(({ props }) =>
    props.children === null || props.children === "X" || props.children === "O");
  return {
    cells,
    pending,
    callbacks,
    move: (index) => act(() => cells()[index].props.onClick()),
    mode: (label) => act(() => buttons().find(({ props }) => props.children === label).props.onClick()),
    board: () => cells().map(({ props }) => props.children),
  };
}

test("Tic Tac Toe rejects extra moves during the pending AI turn", async (t) => {
  const game = await startGame(t);
  game.move(0);
  assert.equal(game.pending.size, 1);
  const disabled = game.cells().every(({ props }) => props.disabled);
  game.move(1);
  assert.deepEqual(game.board(), ["X", null, null, null, null, null, null, null, null]);
  assert.equal(disabled, true);

  act(game.callbacks[0]);
  assert.deepEqual(game.board(), ["X", null, null, null, "O", null, null, null, null]);
  assert.equal(game.cells()[1].props.disabled, false);
});

test("Tic Tac Toe ignores an obsolete AI callback after changing modes", async (t) => {
  const game = await startGame(t);
  game.move(0);
  game.mode("vs Human");
  assert.equal(game.pending.size, 0);
  game.move(1);
  game.move(2);
  assert.deepEqual(game.board(), [null, "X", "O", null, null, null, null, null, null]);

  act(game.callbacks[0]); // Simulate delivery of an already obsolete callback.
  assert.deepEqual(game.board(), [null, "X", "O", null, null, null, null, null, null]);
});

test("An obsolete AI callback cannot replace or unlock a newer pending turn", async (t) => {
  const game = await startGame(t);
  game.move(0);
  game.mode("vs AI");
  game.move(1);
  assert.equal(game.pending.size, 1);
  assert.equal(game.callbacks.length, 2);

  act(game.callbacks[0]);
  assert.deepEqual(game.board(), [null, "X", null, null, null, null, null, null, null]);
  assert.equal(game.cells().every(({ props }) => props.disabled), true);
  act(game.callbacks[1]);
  assert.equal(game.board().filter((cell) => cell === "O").length, 1);
  assert.equal(game.board()[1], "X");
});

import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("Tetris ignores gameplay keys in the pause dialog and handles them after resume", async (context) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", ssr: { noExternal: ["styled-components"] } });
  context.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Tetris } = await server.ssrLoadModule("/src/games/Tetris/index.jsx");

  const document = new EventTarget();
  let drawFrame;
  const window = Object.assign(new EventTarget(), {
    document,
    requestAnimationFrame: (callback) => { drawFrame = callback; return 1; },
    cancelAnimationFrame: () => {},
  });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  let tree;
  context.after(() => {
    try { act(() => tree?.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });
  let draws = [];
  const canvas = {
    fillRect(...args) { draws.push([this.fillStyle, ...args]); },
    strokeRect() {},
    fillText() {},
  };
  let timestamp = 0;
  function board() {
    draws = [];
    act(() => drawFrame(timestamp += 16));
    return draws;
  }
  act(() => {
    tree = create(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
      React.createElement(GameShell, { title: "Tetris" }, React.createElement(Tetris))),
      { createNodeMock: (node) => node.type === "canvas" ? { getContext: () => canvas } : null });
  });
  function press(key) {
    const event = Object.assign(new Event("keydown", { cancelable: true }), { key });
    act(() => window.dispatchEvent(event));
    return event.defaultPrevented;
  }

  assert.equal(press("p"), true);
  const dialog = () => tree.root.findAllByProps({ role: "dialog" });
  assert.ok(dialog().length);
  const pausedBoard = board();
  for (const key of ["ArrowLeft", "ArrowRight", "ArrowDown", "ArrowUp", " ", "h"]) {
    assert.equal(press(key), false, key + " must be left to the pause dialog");
    assert.deepEqual(board(), pausedBoard, key + " must not change the paused board");
  }
  const resume = tree.root.findAllByType("button").find((button) => button.children.includes("Resume Game"));
  assert.ok(resume);
  act(() => resume.props.onClick());
  assert.equal(dialog().length, 0);
  assert.equal(press("ArrowLeft"), true);
  assert.notDeepEqual(board(), pausedBoard);
  act(() => tree.unmount());
  tree = null;
  assert.equal(press("ArrowLeft"), false, "listener removed on unmount");
});

import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("Match 3 uses one tab stop and supports keyboard gem selection and swaps", async (context) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", ssr: { noExternal: ["styled-components"] } });
  context.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Match3 } = await server.ssrLoadModule("/src/games/Match3/index.jsx");
  const document = new EventTarget();
  const previous = { window: globalThis.window, document: globalThis.document };
  Object.assign(globalThis, { window: Object.assign(new EventTarget(), { document }), document });
  let tree;
  let focused;
  const mocks = new Map();
  act(() => {
    tree = create(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
      React.createElement(GameShell, { title: "Match 3" }, React.createElement(Match3))),
      { createNodeMock: (node) => {
        if (node.type !== "button" || !node.props["aria-label"]?.includes("row")) return null;
        const [, row, col] = node.props["aria-label"].match(/row (\d+), column (\d+)/);
        const index = (Number(row) - 1) * 8 + Number(col) - 1;
        if (mocks.has(index)) return mocks.get(index);
        const mock = { focus() { focused = index; } };
        mocks.set(index, mock);
        return mock;
      } });
  });
  context.after(() => {
    try { act(() => tree.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });
  const grid = tree.root.findAllByType("div").find((node) => node.props.role === "grid");
  assert.ok(grid);
  const gems = () => grid.findAllByType("button");
  assert.equal(gems().length, 64);
  assert.match(gems()[0].props["aria-label"], /row 1, column 1/i);
  assert.equal(gems().filter((gem) => gem.props.tabIndex === 0).length, 1);
  assert.equal(gems()[0].props.tabIndex, 0);
  function press(index, key, expected) {
    let prevented = false;
    act(() => gems()[index].props.onKeyDown({key, preventDefault() { prevented = true; }}));
    assert.equal(prevented, true);
    assert.equal(gems()[expected].props.tabIndex, 0);
  }
  act(() => gems()[0].props.onClick()); // Native buttons dispatch click on Enter/Space.
  assert.equal(gems()[0].props["aria-pressed"], true);
  press(0, "ArrowRight", 1);
  assert.equal(focused, 1);
  act(() => gems()[1].props.onClick()); // Activating an adjacent gem attempts the swap.
  assert.equal(gems().filter((gem) => gem.props["aria-pressed"]).length, 0);
  press(1, "ArrowDown", 9);
  assert.equal(focused, 9);
  press(9, "Home", 8);
  press(8, "ArrowLeft", 8);
  press(8, "End", 15);
});

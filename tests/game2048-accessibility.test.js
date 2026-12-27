import test from "node:test";
import assert from "node:assert/strict";
import React from "react";
import { act, create } from "react-test-renderer";
import { MemoryRouter } from "react-router-dom";
import { createServer } from "vite";

test("2048 exposes its board as a grid whose cells say their position and value", async (context) => {
  const server = await createServer({ server: { middlewareMode: true, hmr: false }, appType: "custom", ssr: { noExternal: ["styled-components"] } });
  context.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Game2048 } = await server.ssrLoadModule("/src/games/Game2048/index.jsx");

  const document = new EventTarget();
  const window = Object.assign(new EventTarget(), { document });
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  // Two tiles of 2 are placed in the first two empty cells, so the start is always the same.
  context.mock.method(Math, "random", () => 0);
  let tree;
  context.after(() => {
    try { act(() => tree?.unmount()); }
    finally { Object.assign(globalThis, previous); }
  });
  act(() => {
    tree = create(React.createElement(MemoryRouter, { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
      React.createElement(GameShell, { title: "2048" }, React.createElement(Game2048))));
  });

  const byRole = (node, role) => node.findAll((child) => child.type === "div" && child.props.role === role);
  const [grid, ...otherGrids] = byRole(tree.root, "grid");
  assert.equal(otherGrids.length, 0);
  assert.equal(grid.props["aria-label"], "2048 board");
  assert.equal(grid.props["aria-rowcount"], 4);
  assert.equal(grid.props["aria-colcount"], 4);
  const rows = () => byRole(grid, "row");
  assert.deepEqual(rows().map((row) => row.props["aria-rowindex"]), [1, 2, 3, 4]);
  const labels = () => rows().map((row) => byRole(row, "gridcell").map((cell) => cell.props["aria-label"]));
  const boardWith = (tiles) => Array.from({ length: 4 }, (_, r) => Array.from({ length: 4 }, (_, c) => (
    `Row ${r + 1}, column ${c + 1}: ${tiles[`${r},${c}`] ?? "empty"}`)));

  assert.deepEqual(labels(), boardWith({ "0,0": 2, "0,1": 2 }));
  const cells = byRole(grid, "gridcell");
  assert.deepEqual(cells.map((cell) => cell.props["aria-colindex"]), [1,2,3,4,1,2,3,4,1,2,3,4,1,2,3,4]);
  assert.equal(cells[0].props.children, 2);
  assert.equal(cells[15].props.children, "");

  // The labels follow the tiles: 2 and 2 merge on the right, and a new 2 takes the first empty cell.
  act(() => window.dispatchEvent(Object.assign(new Event("keydown", { cancelable: true }), { key: "ArrowRight" })));
  assert.deepEqual(labels(), boardWith({ "0,0": 2, "0,3": 4 }));
});

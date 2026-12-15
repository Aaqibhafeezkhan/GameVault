import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("Minesweeper switches between revealing and flagging cells", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "test-game-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx")) return `
          const shell = { setScore() {}, setGameOver() {} };
          export const useGameShell = () => shell;
        `;
      },
    }],
  });
  t.after(() => server.close());
  const { default: Minesweeper } = await server.ssrLoadModule("/src/games/Minesweeper/index.jsx");
  t.mock.method(Math, "random", () => 0.37);
  let tree;
  act(() => { tree = create(createElement(Minesweeper)); });
  t.after(() => act(() => tree.unmount()));

  const cells = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$revealed"));
  const click = (index) => act(() => cells()[index].props.onClick());
  const button = (label) => tree.root.findAllByType("button").find((node) =>
    [node.props.children].flat(Infinity).join("").startsWith(label));
  const press = (label) => act(() => button(label).props.onClick());
  const rightClick = (index) => {
    let prevented = false;
    act(() => cells()[index].props.onContextMenu({ preventDefault() { prevented = true; } }));
    assert.equal(prevented, true);
  };
  const assertFlag = (index, flagged) => {
    assert.equal(cells()[index].props.$flagged, flagged);
    assert.equal(cells()[index].props.$revealed, false);
  };

  press("Easy");
  assert.equal(button("Flag mode").props["aria-pressed"], false);
  press("Flag mode");
  assert.equal(button("Flag mode").props["aria-pressed"], true);
  click(1);
  assertFlag(1, true);
  assert.equal(cells()[1].props.children, "🚩");
  click(1);
  assertFlag(1, false);
  click(1);
  click(9);
  assert.ok(cells().every((cell) => !cell.props.$revealed));

  press("Flag mode");
  assert.equal(button("Flag mode").props["aria-pressed"], false);
  rightClick(10);
  assertFlag(10, true);
  rightClick(10);
  assertFlag(10, false);
  click(0);
  assert.equal(cells()[0].props.$revealed, true);
  assertFlag(1, true);
  assertFlag(9, true);
  rightClick(1);
  assertFlag(1, false);
  click(1);
  assert.equal(cells()[1].props.$revealed, true);

  press("Flag mode");
  press("New Game");
  assert.equal(button("Flag mode").props["aria-pressed"], false);
  assert.ok(cells().every((cell) => !cell.props.$flagged && !cell.props.$revealed));
  click(0);
  assert.equal(cells()[0].props.$revealed, true);
});

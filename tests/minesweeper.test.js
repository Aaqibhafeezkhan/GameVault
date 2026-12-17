import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountGame(t, options) {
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
  act(() => { tree = create(createElement(Minesweeper), options); });
  t.after(() => act(() => tree.unmount()));

  return tree;
}

test("Minesweeper switches between revealing and flagging cells", async (t) => {
  const tree = await mountGame(t);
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

test("Minesweeper keeps one tab stop and moves focus without revealing covered cells", async (t) => {
  let focused;
  const tree = await mountGame(t, {
    createNodeMock: (node) => ({ focus() { focused = node.props["aria-label"]; } }),
  });
  const click = (label) => act(() => tree.root.findAllByType("button")
    .find((node) => [node.props.children].flat().join("").startsWith(label)).props.onClick());
  click("Easy");
  const cells = () => tree.root.findByProps({ role: "grid" }).findAllByType("button");
  const tabStop = () => {
    const stops = cells().filter((node) => node.props.tabIndex === 0);
    assert.equal(stops.length, 1);
    return stops[0];
  };
  function key(key, options = {}) {
    let prevented = false;
    act(() => tabStop().props.onKeyDown({ key, preventDefault() { prevented = true; }, ...options }));
    return prevented;
  }

  assert.equal(cells().length, 81);
  assert.ok(cells().every((node) => node.props.type === "button" && node.props["aria-label"].endsWith("covered")));
  assert.equal(tabStop(), cells()[0]);
  assert.equal(key("ArrowLeft"), true);
  assert.equal(tabStop(), cells()[0]);
  key("ArrowRight");
  key("ArrowDown");
  assert.equal(tabStop(), cells()[10]);
  assert.equal(focused, "Row 2, column 2: covered");
  assert.equal(key("Tab"), false);
  assert.equal(key("Enter"), false);
  assert.equal(key(" "), false);
  assert.equal(key("Enter", { repeat: true }), true);
  assert.equal(key("f", { nativeEvent: { isComposing: true } }), false);
  assert.equal(key("f", { ctrlKey: true }), false);
  assert.equal(key("f"), true);
  assert.equal(tabStop().props["aria-label"], "Row 2, column 2: flagged");
  key("f", { repeat: true });
  assert.equal(tabStop().props.children, "🚩");
  key("f");
  key("End");
  assert.equal(tabStop(), cells()[17]);
  key("ArrowRight");
  assert.equal(tabStop(), cells()[17]);
  key("Home", { ctrlKey: true });
  act(() => tabStop().props.onClick());
  assert.match(tabStop().props["aria-label"], /: (empty|\d adjacent)/);
  assert.ok(cells().every((node) => !node.props["aria-label"].endsWith(": mine")));
  key("End", { ctrlKey: true });
  assert.equal(tabStop(), cells()[80]);
  click("New Game");
  assert.equal(tabStop(), cells()[0]);
});

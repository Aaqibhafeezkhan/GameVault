import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

// Legal games from an empty board, with neither side winning before move 42.
const DRAW_MOVES = [
  6, 3, 2, 4, 1, 6, 6, 1, 6, 2, 0, 6, 0, 3,
  3, 3, 4, 6, 2, 1, 1, 0, 2, 5, 3, 5, 3, 4,
  0, 5, 5, 0, 4, 5, 5, 1, 0, 4, 1, 4, 2, 2,
];
const WIN_MOVES = [
  2, 1, 2, 0, 3, 3, 2, 4, 3, 2, 6, 1, 2, 5,
  4, 6, 5, 4, 2, 3, 0, 3, 5, 0, 6, 5, 4, 6,
  4, 4, 6, 5, 5, 6, 3, 0, 1, 0, 1, 1, 1, 0,
];

test("Connect Four finishes a full board through either move handler", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "test-game-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx")) return `
          export const shell = { setScore() {}, setGameOver() {} };
          export const useGameShell = () => shell;
        `;
      },
    }],
  });
  t.after(() => server.close());
  const { default: Connect4 } = await server.ssrLoadModule("/src/games/Connect4/index.jsx");
  const { shell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");

  for (const [name, vsAi, moves, expected] of [
    ["a player's last drop draws", false, DRAW_MOVES, "Draw"],
    ["the delayed AI drop draws", true, DRAW_MOVES, "Draw"],
    ["a player's last drop can still win", false, WIN_MOVES, "P2 wins!"],
    ["the delayed AI drop can still win", true, WIN_MOVES, "P2 wins!"],
  ]) {
    await t.test(name, (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      const finish = t.mock.method(shell, "setGameOver");
      let sample = 0;
      t.mock.method(Math, "random", () => sample);
      let tree;
      act(() => { tree = create(createElement(Connect4)); });
      t.after(() => act(() => tree.unmount()));
      const buttons = (label) => tree.root.findAllByType("button")
        .filter((node) => node.props.children === label);
      const click = (label, index = 0) => act(() => buttons(label)[index].props.onClick());
      const discs = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$win"));
      const filled = () => discs().filter((disc) => disc.props.$player !== null).length;
      const status = () => {
        const region = tree.root.findAllByType("div").filter((node) => node.props.role === "status");
        assert.equal(region.length, 1);
        assert.equal(region[0].props["aria-atomic"], "true");
        return region[0].props.children;
      };
      const tick = (ms) => act(() => t.mock.timers.tick(ms));

      click(vsAi ? "Easy" : "vs Human");
      assert.equal(status(), "P1's turn");
      moves.forEach((column, index) => {
        if (vsAi && index % 2 === 1) {
          const openColumns = discs().slice(0, 7)
            .flatMap((disc, col) => disc.props.$player === null ? [col] : []);
          assert.ok(openColumns.includes(column));
          sample = (openColumns.indexOf(column) + 0.5) / openColumns.length;
          tick(399);
          assert.equal(filled(), index);
          assert.equal(finish.mock.callCount(), 1);
          tick(1);
        } else {
          click("▼", column);
        }
        assert.equal(filled(), index + 1);
        if (index < moves.length - 1) assert.equal(status(), index % 2 === 0 ? "P2's turn" : "P1's turn");
      });

      assert.equal(status(), expected);
      assert.equal(discs().filter((disc) => disc.props.$win).length, expected === "Draw" ? 0 : 4);
      assert.deepEqual(finish.mock.calls.map(({ arguments: [over] }) => over), [false, true]);
      click("New Game");
      assert.equal(status(), "P1's turn");
      assert.equal(filled(), 0);
      assert.equal(finish.mock.calls.at(-1).arguments[0], false);
    });
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { SIZE, EMPTY, RED, BLACK } from "../src/games/Checkers/rules.js";

test("Checkers completes capture chains before passing the turn", async (t) => {
  const boardFixture = "virtual:checkers-starting-board";
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "checkers-test-fixtures",
      enforce: "pre",
      resolveId(id, importer) {
        if (id === boardFixture || (id === "./rules.js" && importer?.endsWith("/Checkers/index.jsx"))) {
          return `\0${boardFixture}`;
        }
      },
      load(id) {
        if (id === `\0${boardFixture}`) return `
          export * from "/src/games/Checkers/rules.js";
          let board;
          export const setStartingBoard = (value) => { board = value; };
          export const initialBoard = () => board;
        `;
        if (id.endsWith("/GameShell/GameShell.jsx")) return `
          const shell = { setScore() {}, setGameOver() {} };
          export const useGameShell = () => shell;
        `;
      },
    }],
  });
  t.after(() => server.close());
  const { default: Checkers } = await server.ssrLoadModule("/src/games/Checkers/index.jsx");
  const { setStartingBoard } = await server.ssrLoadModule(boardFixture);

  function play(t, pieces) {
    const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
    for (const [row, col, player] of pieces) board[row][col] = player;
    setStartingBoard(board);
    t.mock.timers.enable({ apis: ["setTimeout"] });
    let tree;
    act(() => { tree = create(createElement(Checkers)); });
    t.after(() => act(() => tree.unmount()));
    const square = (r, c) => tree.root.findAll((node) => Object.hasOwn(node.props, "$dark"))[r * SIZE + c];
    const piece = (r, c) => square(r, c).findAll((node) => Object.hasOwn(node.props, "$player"))[0]?.props;
    return {
      click: (r, c) => act(() => square(r, c).props.onClick()),
      tick: (ms) => act(() => t.mock.timers.tick(ms)),
      piece,
      hasTarget: (r, c) => square(r, c).findAllByType("div")[0].children.length === 1,
      hasTurn: (label) => tree.root.findAllByType("div").some((node) => node.props.children === label),
    };
  }

  await t.test("the human must continue with the piece that just landed", (t) => {
    const { click, tick, piece, hasTarget, hasTurn } = play(t, [
      [5, 0, RED], [4, 1, BLACK], [2, 3, BLACK], [0, 1, BLACK], [5, 6, RED], [4, 5, BLACK],
    ]);
    click(5, 0);
    click(3, 2);
    assert.equal(piece(4, 1), undefined);
    assert.equal(piece(3, 2).$player, RED);
    assert.equal(hasTarget(1, 4), true);
    assert.equal(hasTurn("Your Turn (Red)"), true);

    click(5, 6);
    assert.equal(hasTarget(3, 4), false);
    click(3, 4);
    tick(600);
    assert.equal(piece(5, 6).$player, RED);
    assert.equal(piece(4, 5).$player, BLACK);
    assert.equal(piece(2, 3).$player, BLACK);
    assert.equal(hasTurn("Your Turn (Red)"), true);

    click(1, 4);
    assert.equal(piece(3, 2), undefined);
    assert.equal(piece(2, 3), undefined);
    assert.equal(piece(1, 4).$player, RED);
    assert.equal(hasTurn("AI Turn (Black)"), true);
    tick(600);
    assert.equal(piece(6, 7).$player, BLACK);
  });

  await t.test("the AI makes both captures during one delayed turn", (t) => {
    const { click, tick, piece, hasTurn } = play(t, [
      [6, 7, RED], [3, 2, RED], [5, 4, RED], [1, 0, RED], [2, 1, BLACK],
    ]);
    click(6, 7);
    click(5, 6);
    assert.equal(hasTurn("AI Turn (Black)"), true);
    tick(599);
    assert.equal(piece(2, 1).$player, BLACK);
    assert.equal(piece(3, 2).$player, RED);
    assert.equal(piece(5, 4).$player, RED);
    tick(1);
    assert.equal(piece(2, 1), undefined);
    assert.equal(piece(3, 2), undefined);
    assert.equal(piece(4, 3), undefined);
    assert.equal(piece(5, 4), undefined);
    assert.equal(piece(6, 5).$player, BLACK);
    assert.equal(hasTurn("Your Turn (Red)"), true);
  });

  await t.test("the AI stops on promotion even when the new king could jump back", (t) => {
    const { click, tick, piece, hasTurn } = play(t, [
      [3, 6, RED], [6, 1, RED], [6, 3, RED], [5, 0, BLACK],
    ]);
    click(3, 6);
    click(2, 5);
    assert.equal(hasTurn("AI Turn (Black)"), true);
    tick(600);
    assert.equal(piece(6, 1), undefined);
    assert.equal(piece(7, 2).$player, BLACK);
    assert.equal(piece(7, 2).children, "♔");
    assert.equal(piece(6, 3).$player, RED);
    assert.equal(piece(5, 4), undefined);
    assert.equal(hasTurn("Your Turn (Red)"), true);
  });
});

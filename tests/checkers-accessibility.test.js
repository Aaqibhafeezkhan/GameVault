import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { SIZE, EMPTY, RED, BLACK, RED_KING, BLACK_KING } from "../src/games/Checkers/rules.js";

async function mountCheckers(t, pieces, options = {}) {
  const boardFixture = "virtual:checkers-a11y-board";
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "checkers-a11y-fixtures",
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

  const board = Array.from({ length: SIZE }, () => Array(SIZE).fill(EMPTY));
  for (const [row, col, player] of pieces) board[row][col] = player;
  setStartingBoard(board);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  if (options.random !== undefined) t.mock.method(Math, "random", () => options.random);

  const focusLog = [];
  let tree;
  act(() => {
    tree = create(createElement(Checkers), {
      createNodeMock: (node) => ({
        focus() {
          if (node.props && node.props.role === "gridcell") focusLog.push(node.props["aria-label"]);
        },
      }),
    });
  });
  t.after(() => act(() => tree.unmount()));

  const grid = () => tree.root.find((node) => node.type === "div" && node.props.role === "grid");
  const rows = () => grid().findAll((node) => node.type === "div" && node.props.role === "row");
  const cells = () => grid().findAll((node) => node.type === "div" && node.props.role === "gridcell");
  const cell = (r, c) => cells()[r * SIZE + c];
  const live = () => [tree.root.find((node) => node.type === "div" && node.props.role === "status").props.children]
    .flat(Infinity).join("");
  const tabStop = () => {
    const stops = cells().filter((node) => node.props.tabIndex === 0);
    assert.equal(stops.length, 1, "exactly one cell is in the tab order");
    return stops[0];
  };
  const activeIndex = () => cells().findIndex((node) => node.props.tabIndex === 0);
  function press(key, opts = {}) {
    let prevented = false;
    act(() => {
      tabStop().props.onKeyDown({
        key,
        ctrlKey: Boolean(opts.ctrlKey),
        preventDefault() { prevented = true; },
        stopPropagation() {},
      });
    });
    return prevented;
  }
  const tick = (ms) => act(() => t.mock.timers.tick(ms));
  const pieceAt = (r, c) => cell(r, c).findAll((node) => Object.hasOwn(node.props, "$player"))[0]?.props;
  const hasTurn = (label) => tree.root.findAllByType("div").some((node) => node.props.children === label);
  const focusedCoord = () => {
    const label = focusLog[focusLog.length - 1];
    const match = /^Row (\d+), column (\d+)/.exec(label || "");
    assert.ok(match, `expected a focused gridcell label, got ${label}`);
    return [Number(match[1]) - 1, Number(match[2]) - 1];
  };

  return { tree, grid, rows, cells, cell, live, tabStop, activeIndex, press, tick, pieceAt, hasTurn, focusLog, focusedCoord };
}

test("Checkers exposes grid, row and gridcell semantics with labels and one roving tab stop", async (t) => {
  const { grid, rows, cells, cell, live, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [6, 1, RED], [1, 2, RED_KING], [0, 1, BLACK], [2, 1, BLACK_KING],
  ]);

  assert.equal(grid().props["aria-label"], "Checkers board");
  assert.equal(grid().props["aria-rowcount"], SIZE);
  assert.equal(grid().props["aria-colcount"], SIZE);

  assert.deepEqual(rows().map((row) => row.props["aria-rowindex"]), [1, 2, 3, 4, 5, 6, 7, 8]);
  assert.equal(cells().length, SIZE * SIZE);
  assert.deepEqual(
    cells().map((node) => node.props["aria-colindex"]),
    Array.from({ length: SIZE * SIZE }, (_, index) => (index % SIZE) + 1),
  );

  assert.equal(cell(5, 0).props["aria-label"], "Row 6, column 1, red piece");
  assert.equal(cell(1, 2).props["aria-label"], "Row 2, column 3, red king");
  assert.equal(cell(0, 1).props["aria-label"], "Row 1, column 2, black piece");
  assert.equal(cell(2, 1).props["aria-label"], "Row 3, column 2, black king");
  assert.equal(cell(4, 4).props["aria-label"], "Row 5, column 5, empty");

  // The first playable red piece is the single tab stop.
  assert.equal(activeIndex(), 5 * SIZE);
  assert.equal(cells().filter((node) => node.props.tabIndex === 0).length, 1);
  assert.equal(cells().filter((node) => node.props.tabIndex === -1).length, SIZE * SIZE - 1);

  assert.equal(live(), "Red to move.");

  // Focusing a square moves the roving tab stop to it.
  act(() => cell(2, 3).props.onFocus());
  assert.equal(activeIndex(), 2 * SIZE + 3);
});

test("Checkers supports arrow, Home and End navigation with clamping and leaves Tab alone", async (t) => {
  const { press, activeIndex, focusedCoord } = await mountCheckers(t, [[5, 0, RED], [0, 1, BLACK]]);

  assert.equal(activeIndex(), 40);
  // Edges clamp.
  assert.equal(press("ArrowLeft"), true);
  assert.equal(activeIndex(), 40);
  assert.deepEqual(focusedCoord(), [5, 0]);

  assert.equal(press("ArrowUp"), true);
  assert.equal(activeIndex(), 32);
  assert.deepEqual(focusedCoord(), [4, 0]);

  assert.equal(press("ArrowRight"), true);
  assert.equal(activeIndex(), 33);
  assert.equal(press("ArrowDown"), true);
  assert.equal(activeIndex(), 41);

  // Home and End move within the row; Ctrl+Home and Ctrl+End move to the corners.
  assert.equal(press("Home"), true);
  assert.equal(activeIndex(), 40);
  assert.equal(press("End"), true);
  assert.equal(activeIndex(), 47);
  assert.equal(press("ArrowRight"), true);
  assert.equal(activeIndex(), 47);
  assert.equal(press("ArrowDown"), true);
  assert.equal(activeIndex(), 55);
  assert.equal(press("ArrowDown"), true);
  assert.equal(activeIndex(), 63);
  assert.equal(press("ArrowDown"), true);
  assert.equal(activeIndex(), 63);
  assert.deepEqual(focusedCoord(), [7, 7]);

  assert.equal(press("Home", { ctrlKey: true }), true);
  assert.equal(activeIndex(), 0);
  assert.equal(press("ArrowUp"), true);
  assert.equal(activeIndex(), 0);
  assert.equal(press("ArrowLeft"), true);
  assert.equal(activeIndex(), 0);
  assert.equal(press("End", { ctrlKey: true }), true);
  assert.equal(activeIndex(), 63);

  // Tab and unhandled keys are not hijacked.
  assert.equal(press("Tab"), false);
  assert.equal(press("Escape"), false);
  assert.equal(activeIndex(), 63);
});

test("Checkers selects and moves pieces by keyboard and announces turns around the AI move", async (t) => {
  const { cell, live, press, tick, pieceAt, hasTurn, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [0, 1, BLACK],
  ], { random: 0 });

  // Select the red piece at row 6, column 1.
  assert.equal(press("Enter"), true);
  assert.equal(cell(5, 0).props["aria-label"], "Row 6, column 1, red piece, selected");
  assert.equal(cell(5, 0).props["aria-selected"], true);
  assert.equal(cell(4, 1).props["aria-label"], "Row 5, column 2, empty, legal move");
  assert.equal(live(), "Selected row 6, column 1. Legal moves: row 5 column 2.");

  // An illegal destination is rejected and keeps the selection.
  press("ArrowRight");
  assert.equal(activeIndex(), 41);
  assert.equal(press("Enter"), true);
  assert.equal(live(), "Row 6, column 2 is not a legal move for the selected piece.");
  assert.equal(cell(5, 0).props["aria-label"], "Row 6, column 1, red piece, selected");
  assert.equal(cell(4, 1).props["aria-label"], "Row 5, column 2, empty, legal move");

  // Space moves to the legal destination at row 5, column 2.
  press("ArrowUp");
  assert.equal(activeIndex(), 33);
  assert.equal(press(" "), true);
  assert.equal(pieceAt(5, 0), undefined);
  assert.equal(pieceAt(4, 1).$player, RED);
  assert.equal(cell(4, 1).props["aria-label"], "Row 5, column 2, red piece");
  assert.equal(cell(5, 0).props["aria-label"], "Row 6, column 1, empty");
  assert.ok(cell(4, 1).props["aria-label"].includes("legal move") === false);
  assert.equal(activeIndex(), 33);
  assert.equal(live(), "Moved to row 5, column 2. Black to move.");
  assert.equal(hasTurn("AI Turn (Black)"), true);

  // Input waits while the AI is thinking.
  press("Enter");
  assert.equal(live(), "Wait for the AI to move.");

  // The AI replies after its delay and announces the new turn.
  tick(600);
  assert.equal(pieceAt(0, 1), undefined);
  assert.equal(pieceAt(1, 0).$player, BLACK);
  assert.equal(hasTurn("Your Turn (Red)"), true);
  assert.equal(live(), "Black moved. Red to move.");
  assert.equal(cell(1, 0).props["aria-label"], "Row 2, column 1, black piece");
});

test("Checkers cancels a selection with Escape and explains rejected keyboard input", async (t) => {
  const { cell, live, press, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [6, 1, RED], [0, 1, BLACK],
  ]);

  press("ArrowDown");
  press("ArrowRight");
  assert.equal(activeIndex(), 6 * SIZE + 1);
  press("Enter");
  assert.equal(cell(6, 1).props["aria-label"], "Row 7, column 2, red piece, selected");
  assert.equal(cell(5, 2).props["aria-label"], "Row 6, column 3, empty, legal move");
  assert.equal(live(), "Selected row 7, column 2. Legal moves: row 6 column 3.");

  assert.equal(press("Escape"), true);
  assert.equal(cell(6, 1).props["aria-label"], "Row 7, column 2, red piece");
  assert.equal(cell(6, 1).props["aria-selected"], false);
  assert.equal(cell(5, 2).props["aria-label"], "Row 6, column 3, empty");
  assert.equal(live(), "Selection cleared.");

  press("Home", { ctrlKey: true });
  press("ArrowRight");
  assert.equal(activeIndex(), 1);
  press("Enter");
  assert.equal(live(), "That is not your piece.");

  press("ArrowLeft");
  assert.equal(activeIndex(), 0);
  press("Enter");
  assert.equal(live(), "Select a red piece first.");
});

test("Checkers completes a chained capture with the keyboard", async (t) => {
  const { cell, live, press, tick, pieceAt, hasTurn, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [4, 1, BLACK], [2, 3, BLACK], [0, 7, BLACK],
  ]);

  press("Enter");
  assert.equal(live(), "Selected row 6, column 1. Legal moves: row 4 column 3.");
  assert.equal(cell(3, 2).props["aria-label"], "Row 4, column 3, empty, legal move");
  assert.equal(cell(4, 1).props["aria-label"], "Row 5, column 2, black piece");

  // Jump from row 6, column 1 to row 4, column 3.
  press("ArrowUp");
  press("ArrowUp");
  press("ArrowRight");
  press("ArrowRight");
  assert.equal(activeIndex(), 3 * SIZE + 2);
  assert.equal(press("Enter"), true);
  assert.equal(pieceAt(5, 0), undefined);
  assert.equal(pieceAt(4, 1), undefined);
  assert.equal(pieceAt(3, 2).$player, RED);
  assert.equal(cell(3, 2).props["aria-label"], "Row 4, column 3, red piece, selected");
  assert.equal(cell(1, 4).props["aria-label"], "Row 2, column 5, empty, legal move");
  assert.equal(live(), "Captured at row 4, column 3. Continue with the same piece; select a legal move.");
  assert.equal(hasTurn("Your Turn (Red)"), true);

  // The same piece must continue: the keyboard focus stays on the landing square and jumps again.
  press("ArrowUp");
  press("ArrowUp");
  press("ArrowRight");
  press("ArrowRight");
  assert.equal(activeIndex(), 1 * SIZE + 4);
  assert.equal(press(" "), true);
  assert.equal(pieceAt(3, 2), undefined);
  assert.equal(pieceAt(2, 3), undefined);
  assert.equal(pieceAt(1, 4).$player, RED);
  assert.equal(cell(1, 4).props["aria-label"], "Row 2, column 5, red piece");
  assert.equal(live(), "Moved to row 2, column 5, captured a piece. Black to move.");
  assert.equal(hasTurn("AI Turn (Black)"), true);

  tick(600);
  assert.equal(pieceAt(0, 7), undefined);
  assert.equal(pieceAt(1, 6).$player, BLACK);
  assert.equal(hasTurn("Your Turn (Red)"), true);
  assert.equal(live(), "Black moved. Red to move.");
});

test("Checkers announces a keyboard win and resets with Play Again", async (t) => {
  const { tree, live, press, pieceAt, hasTurn, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [4, 1, BLACK],
  ]);

  press("Enter");
  press("ArrowUp");
  press("ArrowUp");
  press("ArrowRight");
  press("ArrowRight");
  assert.equal(activeIndex(), 3 * SIZE + 2);
  press("Enter");
  assert.equal(pieceAt(4, 1), undefined);
  assert.equal(pieceAt(3, 2).$player, RED);
  assert.equal(live(), "Red wins!");
  assert.equal(hasTurn("🎉 You Win!"), true);

  const playAgain = tree.root
    .findAllByType("button")
    .find((node) => [node.props.children].flat(Infinity).join("") === "Play Again");
  assert.ok(playAgain, "Play Again button is shown after a win");
  act(() => playAgain.props.onClick());
  assert.equal(live(), "New game. Red to move.");
  assert.equal(hasTurn("Your Turn (Red)"), true);
  assert.equal(activeIndex(), 5 * SIZE);
  assert.equal(pieceAt(5, 0).$player, RED);
});

test("Checkers pointer clicks still select and move pieces", async (t) => {
  const { cell, live, tick, pieceAt, hasTurn, activeIndex } = await mountCheckers(t, [
    [5, 0, RED], [0, 1, BLACK],
  ], { random: 0 });

  act(() => cell(5, 0).props.onClick());
  assert.equal(cell(5, 0).props["aria-label"], "Row 6, column 1, red piece, selected");
  assert.equal(cell(4, 1).props["aria-label"], "Row 5, column 2, empty, legal move");

  act(() => cell(4, 1).props.onClick());
  assert.equal(pieceAt(5, 0), undefined);
  assert.equal(pieceAt(4, 1).$player, RED);
  assert.equal(activeIndex(), 4 * SIZE + 1);
  assert.equal(live(), "Moved to row 5, column 2. Black to move.");
  assert.equal(hasTurn("AI Turn (Black)"), true);

  tick(600);
  assert.equal(pieceAt(1, 0).$player, BLACK);
  assert.equal(hasTurn("Your Turn (Red)"), true);
  assert.equal(live(), "Black moved. Red to move.");
});


test("semantic Checkers rows remain real grid containers", () => {
  const source = readFileSync(new URL("../src/games/Checkers/index.jsx", import.meta.url), "utf8");
  assert.match(source, /const SBoard = styled\.div`[\s\S]*?display: flex;[\s\S]*?flex-direction: column;/);
  assert.match(source, /const SRow = styled\.div`[\s\S]*?display: grid;[\s\S]*?grid-template-columns: repeat/);
  assert.doesNotMatch(source, /const SRow = styled\.div`\s*display: contents/);
});

import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountSudoku(t) {
  const fixtures = {
    "virtual:sudoku-a11y-shell": `
      export const shell = {
        gameOver: false,
        setScore() {},
        setGameOver() {},
      };
      export const useGameShell = () => shell;
    `,
    "virtual:sudoku-a11y-timer": `export const useTimer = () => ({
      elapsed: 0, start() {}, stop() {}, reset() {},
    });`,
    "virtual:sudoku-a11y-board": `
      export { validateSudoku } from "/src/utils/sudokuGenerator.js";
      export const generateSudoku = () => {
        const solution = Array.from({ length: 9 }, (_, r) =>
          Array.from({ length: 9 }, (_, c) => (r * 3 + Math.floor(r / 3) + c) % 9 + 1));
        const puzzle = solution.map((row) => [...row]);
        // Keep row 1 col 1 editable (solution = 1) and row 1 col 2 fixed (value = 2).
        // Also leave row 2 col 1 editable (solution = 4) and row 1 col 3 editable (solution = 3).
        puzzle[0][0] = 0;
        puzzle[0][2] = 0;
        puzzle[1][0] = 0;
        return { puzzle, solution };
      };
    `,
  };
  const imports = {
    "../../components/GameShell/GameShell": "virtual:sudoku-a11y-shell",
    "../../hooks/useTimer": "virtual:sudoku-a11y-timer",
    "../../utils/sudokuGenerator": "virtual:sudoku-a11y-board",
  };
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "sudoku-a11y-fixtures",
      enforce: "pre",
      resolveId(id, importer) {
        const target = importer?.endsWith("/games/Sudoku/index.jsx") ? imports[id] : id;
        return Object.hasOwn(fixtures, target) ? "\0" + target : null;
      },
      load(id) { return fixtures[id.slice(1)] ?? null; },
    }],
  });
  t.after(() => server.close());
  const { default: Sudoku } = await server.ssrLoadModule("/src/games/Sudoku/index.jsx");

  let focusedLabel = null;
  let tree;
  act(() => {
    tree = create(createElement(Sudoku), {
      createNodeMock: (node) => ({
        focus() {
          focusedLabel = node.props["aria-label"];
        },
      }),
    });
  });
  t.after(() => act(() => tree.unmount()));

  act(() => {
    tree.root
      .findAllByType("button")
      .find((node) => [node.props.children].flat(Infinity).join("") === "Easy (36 clues)")
      .props.onClick();
  });

  return { tree, getFocusedLabel: () => focusedLabel };
}

test("Sudoku exposes grid semantics, accessible cell names, and fixed clue read-only state", async (t) => {
  const { tree } = await mountSudoku(t);

  const grid = tree.root.find((node) => node.type === "div" && node.props.role === "grid");
  assert.equal(grid.props["aria-label"], "Sudoku board");
  const rows = grid.findAll((node) => node.type === "div" && node.props.role === "row");
  const gridcells = grid.findAll((node) => node.type === "div" && node.props.role === "gridcell");
  const buttons = grid.findAllByType("button");

  assert.equal(rows.length, 9);
  assert.equal(gridcells.length, 81);
  assert.equal(buttons.length, 81);
  assert.ok(buttons.every((btn) => btn.props.type === "button"));

  // Single roving tab stop starting at row 1, column 1.
  const tabStops = buttons.filter((btn) => btn.props.tabIndex === 0);
  assert.equal(tabStops.length, 1);
  assert.equal(tabStops[0], buttons[0]);

  // Editable empty cell vs fixed clue semantics and accessible names.
  assert.equal(gridcells[0].props["aria-readonly"], false);
  assert.equal(buttons[0].props["aria-label"], "Row 1, column 1, empty");

  assert.equal(gridcells[1].props["aria-readonly"], true);
  assert.equal(buttons[1].props["aria-label"], "Row 1, column 2, 2, fixed clue");

  assert.equal(gridcells[9].props["aria-readonly"], false);
  assert.equal(buttons[9].props["aria-label"], "Row 2, column 1, empty");
});

test("Sudoku supports arrow-key navigation, number entry, clearing, and preserves fixed clues", async (t) => {
  const { tree, getFocusedLabel } = await mountSudoku(t);

  const grid = () => tree.root.find((node) => node.type === "div" && node.props.role === "grid");
  const gridcells = () =>
    grid().findAll((node) => node.type === "div" && node.props.role === "gridcell");
  const buttons = () => grid().findAllByType("button");
  const tabStop = () => {
    const stops = buttons().filter((btn) => btn.props.tabIndex === 0);
    assert.equal(stops.length, 1);
    return stops[0];
  };

  function pressKey(key, options = {}) {
    let prevented = false;
    let stopped = false;
    act(() => {
      tabStop().props.onKeyDown({
        key,
        preventDefault() { prevented = true; },
        stopPropagation() { stopped = true; },
        ...options,
      });
    });
    return { prevented, stopped };
  }

  // Focus starts at (0, 0); ArrowLeft/ArrowUp clamp to board edges.
  assert.equal(pressKey("ArrowLeft").prevented, true);
  assert.equal(tabStop(), buttons()[0]);
  assert.equal(gridcells()[0].props["aria-selected"], true);

  // Move right to fixed clue at (0, 1) and verify it cannot be edited or cleared.
  assert.equal(pressKey("ArrowRight").prevented, true);
  assert.equal(tabStop(), buttons()[1]);
  assert.equal(getFocusedLabel(), "Row 1, column 2, 2, fixed clue");
  assert.equal(gridcells()[1].props["aria-selected"], true);
  assert.equal(gridcells()[1].props["aria-readonly"], true);

  pressKey("9");
  assert.equal(buttons()[1].props.children, 2);
  assert.equal(buttons()[1].props["aria-label"], "Row 1, column 2, 2, fixed clue");

  pressKey("Delete");
  pressKey("Backspace");
  assert.equal(buttons()[1].props.children, 2);

  // Move right to editable cell (0, 2), enter a conflicting digit, then clear via Delete.
  pressKey("ArrowRight");
  assert.equal(tabStop(), buttons()[2]);
  assert.equal(getFocusedLabel(), "Row 1, column 3, empty");

  assert.equal(pressKey("2").prevented, true);
  assert.equal(buttons()[2].props.children, 2);
  assert.equal(buttons()[2].props["aria-label"], "Row 1, column 3, 2, conflict");
  assert.equal(gridcells()[2].props["aria-invalid"], true);

  assert.equal(pressKey("Delete").prevented, true);
  assert.equal(buttons()[2].props.children, "");
  assert.equal(buttons()[2].props["aria-label"], "Row 1, column 3, empty");
  assert.equal(gridcells()[2].props["aria-invalid"], undefined);

  // Enter valid digit, then clear via Backspace.
  pressKey("3");
  assert.equal(buttons()[2].props.children, 3);
  assert.equal(buttons()[2].props["aria-label"], "Row 1, column 3, 3");

  assert.equal(pressKey("Backspace").prevented, true);
  assert.equal(buttons()[2].props.children, "");
  assert.equal(buttons()[2].props["aria-label"], "Row 1, column 3, empty");

  // Navigate with ArrowDown, Home, End, Ctrl+End, Ctrl+Home.
  pressKey("Home");
  assert.equal(tabStop(), buttons()[0]);
  pressKey("ArrowDown");
  assert.equal(tabStop(), buttons()[9]);
  assert.equal(getFocusedLabel(), "Row 2, column 1, empty");
  pressKey("End");
  assert.equal(tabStop(), buttons()[17]);
  pressKey("End", { ctrlKey: true });
  assert.equal(tabStop(), buttons()[80]);
  pressKey("Home", { ctrlKey: true });
  assert.equal(tabStop(), buttons()[0]);

  // Tab and modifier shortcuts are not hijacked.
  assert.equal(pressKey("Tab").prevented, false);
  assert.equal(pressKey("1", { ctrlKey: true }).prevented, false);
  assert.equal(buttons()[0].props.children, "");

  // Existing numpad still enters and clears on the keyboard-selected cell.
  const numpadButton = (label) =>
    tree.root
      .findAllByType("button")
      .find(
        (node) =>
          !node.props["aria-label"]?.startsWith("Row ") &&
          [node.props.children].flat(Infinity).join("") === label,
      );

  act(() => numpadButton("5").props.onClick());
  assert.equal(buttons()[0].props.children, 5);
  assert.equal(buttons()[0].props["aria-label"], "Row 1, column 1, 5, conflict");

  act(() => numpadButton("✕").props.onClick());
  assert.equal(buttons()[0].props.children, "");
  assert.equal(buttons()[0].props["aria-label"], "Row 1, column 1, empty");
});

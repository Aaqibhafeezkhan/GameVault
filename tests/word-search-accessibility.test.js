import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

const fixtures = {
  "virtual:word-search-shell": `
    export const shell = {
      gameOver: false,
      score: 0,
      setScore() {},
      setGameOver(value) { shell.gameOver = value; },
    };
    export const useGameShell = () => shell;
  `,
  "virtual:word-search-timer": `export const useTimer = () => ({
    elapsed: 0, start() {}, stop() {}, reset() {},
  });`,
  "virtual:word-search-generator": `
    export const GRID_SIZES = { Easy: 3, Medium: 3, Hard: 3 };
    export function generateRound() {
      const grid = [["A","B","C"],["D","E","F"],["G","H","I"]];
      const placements = [
        { word: "ABC", cells: [[0,0],[0,1],[0,2]] },
        { word: "FED", cells: [[1,2],[1,1],[1,0]] },
        { word: "BEH", cells: [[0,1],[1,1],[2,1]] },
        { word: "HEB", cells: [[2,1],[1,1],[0,1]] },
        { word: "AEI", cells: [[0,0],[1,1],[2,2]] },
        { word: "IEA", cells: [[2,2],[1,1],[0,0]] },
        { word: "CEG", cells: [[0,2],[1,1],[2,0]] },
        { word: "GEC", cells: [[2,0],[1,1],[0,2]] }
      ];
      return { grid, placements, words: placements.map((placement) => placement.word) };
    }
  `,
};
const imports = {
  "../../components/GameShell/GameShell": "virtual:word-search-shell",
  "../../hooks/useTimer": "virtual:word-search-timer",
  "./generator": "virtual:word-search-generator",
};

async function mountWordSearch(t) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "word-search-a11y-fixtures",
      enforce: "pre",
      resolveId(id, importer) {
        const target = importer?.endsWith("/games/WordSearch/index.jsx") ? imports[id] : id;
        return Object.hasOwn(fixtures, target) ? "\0" + target : null;
      },
      load(id) { return fixtures[id.slice(1)] ?? null; },
    }],
  });
  t.after(() => server.close());
  const { default: WordSearch } = await server.ssrLoadModule("/src/games/WordSearch/index.jsx");

  let focusedLabel = null;
  let tree;
  act(() => {
    tree = create(createElement(WordSearch), {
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
      .find((node) => [node.props.children].flat(Infinity).join("") === "Easy (3×3)")
      .props.onClick();
  });

  const grid = () => tree.root.find((node) => node.type === "div" && node.props.role === "grid");
  const rows = () => grid().findAll((node) => node.type === "div" && node.props.role === "row");
  const cells = () => grid().findAll((node) => node.type === "div" && node.props.role === "gridcell");
  const status = () => {
    const region = tree.root.find((node) => node.type === "div" && node.props.role === "status");
    return [region.props.children].flat(Infinity).join("");
  };
  const selectedIndexes = () => cells()
    .map((cell, index) => (cell.props["aria-selected"] === true ? index : -1))
    .filter((index) => index !== -1);
  const tabStop = () => {
    const stops = cells().filter((cell) => cell.props.tabIndex === 0);
    assert.equal(stops.length, 1, "exactly one cell is in the tab order");
    return stops[0];
  };
  function press(key, options = {}) {
    let prevented = false;
    act(() => {
      tabStop().props.onKeyDown({
        key,
        ctrlKey: false,
        preventDefault() { prevented = true; },
        ...options,
      });
    });
    return prevented;
  }
  return { tree, grid, rows, cells, status, selectedIndexes, tabStop, press, getFocusedLabel: () => focusedLabel };
}

test("Word Search exposes grid, row and cell semantics with useful labels and one tab stop", async (t) => {
  const { grid, rows, cells, tabStop, tree } = await mountWordSearch(t);
  assert.equal(grid().props["aria-label"], "Word search grid");
  assert.equal(grid().props["aria-rowcount"], 3);
  assert.equal(grid().props["aria-colcount"], 3);
  assert.deepEqual(rows().map((row) => row.props["aria-rowindex"]), [1, 2, 3]);
  assert.equal(rows().length, 3);
  assert.equal(cells().length, 9);
  assert.deepEqual(cells().map((cell) => cell.props["aria-colindex"]), [1, 2, 3, 1, 2, 3, 1, 2, 3]);
  assert.deepEqual(rows().map((row) => row.findAll((node) => node.type === "div" && node.props.role === "gridcell").length), [3, 3, 3]);
  assert.equal(cells()[0].props["aria-label"], "Row 1, column 1, A");
  assert.equal(cells()[4].props["aria-label"], "Row 2, column 2, E");
  assert.equal(cells()[8].props["aria-label"], "Row 3, column 3, I");
  assert.equal(tabStop(), cells()[0]);
  assert.ok(cells().slice(1).every((cell) => cell.props.tabIndex === -1));
  const wordList = tree.root.find((node) => node.type === "div" && [node.props.children].flat(Infinity).join("") === "WORDS");
  assert.ok(wordList);
});

test("Word Search supports arrow, Home and End navigation with clamped edges and a visible focus target", async (t) => {
  const { cells, tabStop, press, getFocusedLabel } = await mountWordSearch(t);
  assert.equal(press("ArrowLeft"), true);
  assert.equal(tabStop(), cells()[0]);
  assert.equal(press("ArrowUp"), true);
  assert.equal(tabStop(), cells()[0]);
  assert.equal(press("ArrowRight"), true);
  assert.equal(tabStop(), cells()[1]);
  assert.equal(getFocusedLabel(), "Row 1, column 2, B");
  assert.equal(press("ArrowDown"), true);
  assert.equal(tabStop(), cells()[4]);
  assert.equal(getFocusedLabel(), "Row 2, column 2, E");
  assert.equal(press("End"), true);
  assert.equal(tabStop(), cells()[5]);
  assert.equal(press("Home"), true);
  assert.equal(tabStop(), cells()[3]);
  assert.equal(press("End", { ctrlKey: true }), true);
  assert.equal(tabStop(), cells()[8]);
  assert.equal(press("ArrowRight"), true);
  assert.equal(tabStop(), cells()[8]);
  assert.equal(press("Home", { ctrlKey: true }), true);
  assert.equal(tabStop(), cells()[0]);
  assert.equal(press("Tab"), false);
  assert.equal(tabStop(), cells()[0]);
});

test("Word Search keyboard selection finds words in all eight directions and announces completion", async (t) => {
  const { cells, status, selectedIndexes, tabStop, press, getFocusedLabel } = await mountWordSearch(t);
  const position = [0, 0];
  function goTo(r, c) {
    while (position[0] !== r) {
      const key = position[0] < r ? "ArrowDown" : "ArrowUp";
      assert.equal(press(key), true);
      position[0] += position[0] < r ? 1 : -1;
    }
    while (position[1] !== c) {
      const key = position[1] < c ? "ArrowRight" : "ArrowLeft";
      assert.equal(press(key), true);
      position[1] += position[1] < c ? 1 : -1;
    }
  }
  function select(start, target, finishKey = "Enter") {
    goTo(start[0], start[1]);
    assert.equal(press("Enter"), true);
    assert.equal(selectedIndexes().length, 1);
    assert.match(status(), /^Selection started at row /);
    goTo(target[0], target[1]);
    assert.equal(press(finishKey), true);
    assert.equal(selectedIndexes().length, 0);
  }

  const directions = [
    { start: [0, 0], target: [0, 2], word: "ABC", key: "Enter" },
    { start: [1, 2], target: [1, 0], word: "FED", key: " " },
    { start: [0, 1], target: [2, 1], word: "BEH", key: "Enter" },
    { start: [2, 1], target: [0, 1], word: "HEB", key: "Spacebar" },
    { start: [0, 0], target: [2, 2], word: "AEI", key: "Enter" },
    { start: [2, 2], target: [0, 0], word: "IEA", key: " " },
    { start: [0, 2], target: [2, 0], word: "CEG", key: "Enter" },
    { start: [2, 0], target: [0, 2], word: "GEC", key: " " },
  ];

  const foundCellCounts = [3, 6, 7, 7, 8, 8, 9, 9];
  directions.forEach((direction, index) => {
    select(direction.start, direction.target, direction.key);
    const foundCount = cells().filter((cell) => cell.props["aria-label"].endsWith(", found")).length;
    assert.equal(foundCount, foundCellCounts[index]);
    if (index < directions.length - 1) {
      assert.equal(status(), `Found ${direction.word}. ${index + 1} of ${directions.length} words found.`);
    } else {
      assert.equal(status(), `Found ${direction.word}. All ${directions.length} words found! Round complete.`);
    }
  });
  assert.equal(tabStop(), cells()[position[0] * 3 + position[1]]);
});

test("Word Search keyboard selection supports straight-line preview, Escape cancel and rejected submissions", async (t) => {
  const { cells, status, selectedIndexes, press } = await mountWordSearch(t);
  assert.equal(press("Enter"), true);
  assert.equal(press("ArrowDown"), true);
  assert.deepEqual(selectedIndexes(), [0, 3]);
  assert.equal(press("ArrowDown"), true);
  assert.deepEqual(selectedIndexes(), [0, 3, 6]);
  // A move that leaves the line keeps only the anchor until focus lines up again.
  assert.equal(press("ArrowRight"), true);
  assert.deepEqual(selectedIndexes(), [0]);
  assert.equal(press("ArrowRight"), true);
  assert.deepEqual(selectedIndexes(), [0, 4, 8]);
  assert.equal(press("Escape"), true);
  assert.deepEqual(selectedIndexes(), []);
  assert.equal(status(), "Selection cancelled.");
  assert.ok(cells().every((cell) => !cell.props["aria-label"].endsWith(", found")));

  // Starting and finishing on one cell finds nothing and clears the selection.
  assert.equal(press("Enter"), true);
  assert.equal(press("Enter"), true);
  assert.equal(status(), "No word found. Selection cleared.");
  assert.deepEqual(selectedIndexes(), []);

  // Tab and unhandled keys are not hijacked.
  assert.equal(press("Tab"), false);
  assert.equal(press("a"), false);
});

test("Word Search pointer selection still works alongside keyboard controls", async (t) => {
  const { cells, status, selectedIndexes, press } = await mountWordSearch(t);
  const drag = (indexes) => {
    act(() => cells()[indexes[0]].props.onMouseDown());
    indexes.slice(1).forEach((index) => {
      act(() => cells()[index].props.onMouseEnter());
    });
    act(() => cells()[indexes[indexes.length - 1]].props.onMouseUp());
  };
  act(() => cells()[0].props.onMouseDown());
  act(() => cells()[1].props.onMouseEnter());
  assert.deepEqual(selectedIndexes(), [0, 1]);
  act(() => cells()[2].props.onMouseEnter());
  act(() => cells()[2].props.onMouseUp());
  assert.equal(status(), "Found ABC. 1 of 8 words found.");
  assert.equal(cells()[0].props["aria-label"], "Row 1, column 1, A, found");
  assert.equal(cells()[2].props["aria-label"], "Row 1, column 3, C, found");
  assert.deepEqual(selectedIndexes(), []);

  drag([3, 4, 5]);
  assert.equal(status(), "Found FED. 2 of 8 words found.");

  // Pointer drag that does not match a word leaves the board unchanged.
  drag([6, 7, 8]);
  assert.equal(status(), "Found FED. 2 of 8 words found.");
  assert.ok(cells().slice(6).every((cell) => !cell.props["aria-label"].endsWith(", found")));

  // A keyboard selection still starts cleanly after pointer play.
  act(() => cells()[0].props.onMouseDown());
  act(() => cells()[0].props.onMouseUp());
  assert.equal(press("Enter"), true);
  assert.equal(press("ArrowDown"), true);
  assert.equal(press("ArrowDown"), true);
  assert.equal(press("ArrowRight"), true);
  assert.equal(press("ArrowRight"), true);
  assert.equal(press(" "), true);
  assert.equal(status(), "Found AEI. 3 of 8 words found.");
});


test("semantic row wrappers use real grid containers instead of display: contents", () => {
  const source = readFileSync(new URL("../src/games/WordSearch/index.jsx", import.meta.url), "utf8");
  assert.match(source, /const SGrid = styled\.div`[\s\S]*?display: flex;[\s\S]*?flex-direction: column;/);
  assert.match(source, /const SRow = styled\.div`[\s\S]*?display: grid;[\s\S]*?grid-template-columns: repeat/);
  assert.doesNotMatch(source, /const SRow = styled\.div`\s*display: contents/);
  assert.match(source, /role="row" aria-rowindex=\{r \+ 1\} \$cols=\{cols\} \$cell=\{cellSize\}/);
});

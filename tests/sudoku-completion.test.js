import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("Sudoku awards the same final score once for keyboard, keypad, and Hint", async (t) => {
  const fixtures = {
    "virtual:sudoku-test-shell": `
      import { useState } from "react";
      export const scores = [], completions = [];
      let reset;
      export const playAgain = () => reset(false);
      export function useGameShell() {
        const [gameOver, setOver] = useState(false);
        reset = setOver;
        return {
          gameOver,
          setScore(value) { scores.push(value); },
          setGameOver(value) { completions.push(value); setOver(value); },
        };
      }
    `,
    "virtual:sudoku-test-timer": `export const useTimer = () => ({
      elapsed: 10, start() {}, stop() {}, reset() {},
    });`,
    "virtual:sudoku-test-board": `
      export { validateSudoku } from "/src/utils/sudokuGenerator.js";
      export const generateSudoku = () => {
        const solution = Array.from({ length: 9 }, (_, r) =>
          Array.from({ length: 9 }, (_, c) => (r * 3 + Math.floor(r / 3) + c) % 9 + 1));
        const puzzle = solution.map((row) => [...row]);
        puzzle[0][0] = 0;
        return { puzzle, solution };
      };
    `,
  };
  const imports = {
    "../../components/GameShell/GameShell": "virtual:sudoku-test-shell",
    "../../hooks/useTimer": "virtual:sudoku-test-timer",
    "../../utils/sudokuGenerator": "virtual:sudoku-test-board",
  };
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "sudoku-completion-fixtures",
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
  const { scores, completions, playAgain } = await server.ssrLoadModule("virtual:sudoku-test-shell");

  for (const method of ["keyboard", "keypad", "Hint"]) {
    await t.test(method, () => {
      scores.length = 0;
      completions.length = 0;
      let tree;
      act(() => { tree = create(createElement(Sudoku)); });
      try {
        const button = (label) => tree.root.findAllByType("button").find((node) =>
          !node.props["aria-label"]?.startsWith("Row ") && node.children.join("") === label);
        const key = (value) => tree.root.findAllByType("div").find((node) =>
          node.props.onKeyDown).props.onKeyDown({ key: value });
        act(() => button("Easy (36 clues)").props.onClick());
        assert.deepEqual(completions, []);
        const firstCell = tree.root.findByProps({ role: "grid" }).findAllByType("button")[0];
        assert.ok(firstCell);
        act(() => firstCell.props.onClick());
        if (method === "keyboard") {
          act(() => key("2"));
          assert.deepEqual(completions, []);
          act(() => { key("1"); key("1"); });
        } else if (method === "keypad") {
          act(() => button("2").props.onClick());
          assert.deepEqual(completions, []);
          act(() => { button("1").props.onClick(); button("1").props.onClick(); });
        } else {
          act(() => { button("Hint (-50pts)").props.onClick(); button("Hint (-50pts)").props.onClick(); });
        }
        assert.deepEqual(completions, [true]);
        assert.deepEqual(scores, [0, 980]);

        act(() => playAgain());
        assert.ok(button("Easy (36 clues)"));
        act(() => button("Easy (36 clues)").props.onClick());
        act(() => button("Hint (-50pts)").props.onClick());
        assert.deepEqual(completions, [true, true]);
        assert.deepEqual(scores, [0, 980, 0, 980]);
      } finally {
        act(() => tree.unmount());
      }
    });
  }
});

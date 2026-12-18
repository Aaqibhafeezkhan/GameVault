import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { WORD_BANK } from "../src/utils/wordBank.js";

test("Wordle validates guesses and preserves the win and loss paths", async (t) => {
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
  const { default: Wordle } = await server.ssrLoadModule("/src/games/Wordle/index.jsx");
  const { shell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const nonAnswer = "CRANE";
  assert.ok(!WORD_BANK.includes(nonAnswer.toLowerCase()));
  assert.equal(WORD_BANK.find((word) => word.length === 5), "apple");

  for (const outcome of ["win", "loss"]) {
    await t.test(outcome, (t) => {
      t.mock.method(Math, "random", () => 0);
      const complete = t.mock.method(shell, "setGameOver");
      const score = t.mock.method(shell, "setScore");
      const previousWindow = globalThis.window;
      globalThis.window = new EventTarget();
      let tree;
      t.after(() => {
        if (tree) act(() => tree.unmount());
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
      });
      act(() => { tree = create(createElement(Wordle)); });

      const keys = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$wide"));
      const press = (key) => act(() => {
        keys().find((node) => node.props.children === key).props.onClick();
      });
      const type = (word) => [...word].forEach(press);
      const submit = (word) => { type(word); press("ENTER"); };
      const keyboardStates = () => keys().map((key) => key.props.$state);
      const evaluatedTiles = () => tree.root.findAll((node) =>
        Object.hasOwn(node.props, "$filled") && Boolean(node.props.$state));
      const status = () => tree.root.findAll((node) =>
        node.props.role === "status" && !node.props["aria-live"])[0].props.children;
      const announcement = () => tree.root.findByProps({ "aria-live": "polite" }).props.children;
      const reveal = () => tree.root.findAll((node) => Object.hasOwn(node.props, "$won"));

      assert.equal(announcement(), "");
      submit(nonAnswer);
      assert.equal(status(), "");
      assert.equal(
        announcement(),
        "Guess 1 of 6: CRANE. C absent, R absent, A present, N absent, E correct. 5 guesses remaining.",
      );
      // One live region announces the whole guess; tiles are not live regions.
      assert.equal(
        tree.root.findAll((node) =>
          typeof node.type === "string" && node.props["aria-live"]).length,
        1,
      );
      assert.equal(evaluatedTiles().length, 5);
      const before = keyboardStates();
      assert.ok(before.includes("present"));

      submit("ZZZZZ");
      assert.match(status(), /not in the word list/);
      assert.match(announcement(), /^Guess 1 of 6: CRANE\./);
      assert.equal(evaluatedTiles().length, 5);
      assert.deepEqual(keyboardStates(), before);
      assert.equal(complete.mock.callCount(), 1);
      assert.equal(tree.root.findAll((node) => node.props.$filled === true).length, 5);
      press("⌫");
      assert.equal(status(), "");
      assert.equal(tree.root.findAll((node) => node.props.$filled === true).length, 4);
      for (let i = 0; i < 4; i++) press("⌫");

      if (outcome === "win") {
        submit("APPLE");
        assert.equal(evaluatedTiles().length, 10);
        assert.equal(
          announcement(),
          "Guess 2 of 6: APPLE. A correct, P correct, P correct, L correct, E correct. You won! 5 guesses left.",
        );
        assert.equal(reveal()[0].props.$won, true);
        assert.equal(score.mock.calls.at(-1).arguments[0], 500);
      } else {
        for (let i = 0; i < 4; i++) submit(nonAnswer);
        assert.equal(evaluatedTiles().length, 25);
        assert.equal(reveal().length, 0);
        submit(nonAnswer);
        assert.equal(evaluatedTiles().length, 30);
        assert.equal(
          announcement(),
          "Guess 6 of 6: CRANE. C absent, R absent, A present, N absent, E correct. No guesses remaining. Game over. The word was APPLE.",
        );
        assert.equal(reveal()[0].props.children, "The word was: APPLE");
      }
      assert.deepEqual(complete.mock.calls.map(({ arguments: [over] }) => over), [false, true]);
      act(() => {
        tree.root.findAll((node) => node.props.children === "New Word")[0].props.onClick();
      });
      assert.equal(announcement(), "");
      assert.equal(reveal().length, 0);
    });
  }
});

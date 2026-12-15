import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("Number Memory round timers", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "test-game-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx")) {
          return `
            export const shell = { setScore() {}, setGameOver() {} };
            export const useGameShell = () => shell;
          `;
        }
      },
    }],
  });
  t.after(() => server.close());
  const { default: NumberMemory } = await server.ssrLoadModule(
    "/src/games/NumberMemory/index.jsx",
  );
  const { shell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");

  for (const phase of ["display", "correct", "wrong", "last life", "unmount"]) {
    await t.test(`cancel pending callback during ${phase}`, (t) => {
      t.mock.timers.enable({ apis: ["setTimeout"] });
      t.mock.method(Math, "random", () => 0.1);
      const schedule = t.mock.method(globalThis, "setTimeout");
      const gameOver = t.mock.method(shell, "setGameOver");
      let tree;
      act(() => { tree = create(createElement(NumberMemory)); });
      t.after(() => {
        if (tree) act(() => tree.unmount());
      });
      const click = (label) => act(() => {
        tree.root.findAllByType("button").find((b) => b.props.children === label).props.onClick();
      });
      const tick = (ms) => act(() => { t.mock.timers.tick(ms); });
      const showSequence = () => [400, 900, 900, 900].forEach(tick);
      const inputs = () => tree.root.findAllByType("input");

      click("Start");
      if (phase === "display") {
        tick(400);
      } else {
        const attempts = phase === "last life" || phase === "unmount" ? 3 : 1;
        for (let life = 0; life < attempts; life++) {
          if (life > 0) tick(800);
          showSequence();
          if (phase === "correct") {
            act(() => inputs()[0].props.onChange({ target: { value: "111" } }));
          }
          click("OK");
        }
      }

      if (phase === "unmount") {
        act(() => tree.unmount());
        tree = null;
        tick(600);
      } else {
        schedule.mock.resetCalls();
        click("Restart");
        tick(400);
        tick(900);
        tick(900);
        tick(899);
        assert.equal(inputs().length, 0);
        tick(1);
        // Only the new sequence should schedule its four display timers.
        assert.equal(schedule.mock.callCount(), 4);
        assert.equal(inputs()[0].props.placeholder, "Type 3 digits");
      }
      assert.ok(gameOver.mock.calls.every(({ arguments: [over] }) => !over));
    });
  }
});

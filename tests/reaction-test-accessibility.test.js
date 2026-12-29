import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountReactionTest(t) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "reaction-test-fixtures",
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
  const { default: ReactionTest } = await server.ssrLoadModule(
    "/src/games/ReactionTest/index.jsx",
  );

  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  t.mock.method(Math, "random", () => 0); // shortest delay: 1000ms

  let tree;
  act(() => {
    tree = create(createElement(ReactionTest));
  });
  t.after(() => act(() => tree.unmount()));

  const playArea = () => tree.root.findByType("button");
  const status = () =>
    [tree.root.find((node) => node.props.role === "status").props.children]
      .flat(Infinity)
      .join("");
  // A native <button> fires onClick for Enter and Space, so activating it
  // here is exactly what keyboard activation does in the browser.
  const activate = () => act(() => playArea().props.onClick());
  const tick = (ms) => act(() => t.mock.timers.tick(ms));

  return { playArea, status, activate, tick };
}

test("Reaction Test play area is a native button with a polite status region", async (t) => {
  const { playArea, status } = await mountReactionTest(t);

  assert.equal(playArea().props.type, "button");
  assert.equal(
    playArea().props["aria-label"],
    "Reaction test ready. Activate to start.",
  );
  assert.equal(status(), "Reaction test ready. Activate to start.");
});

test("Reaction Test supports keyboard start, early penalty, reaction, results and restart", async (t) => {
  const { playArea, status, activate, tick } = await mountReactionTest(t);

  // Keyboard start.
  activate();
  assert.equal(status(), "Round 1 of 5. Wait for the signal.");
  assert.equal(playArea().props["aria-label"], status());

  // Early activation keeps the +1000ms penalty and moves to round 2.
  activate();
  tick(500);
  assert.equal(status(), "Round 2 of 5. Wait for the signal.");

  // Rounds 2-5: wait for the signal, react after 250ms.
  for (let round = 2; round <= 5; round += 1) {
    tick(1000);
    assert.equal(status(), "React now!");
    tick(250);
    activate();
    if (round < 5) {
      assert.equal(status(), `Round ${round} of 5 complete.`);
      tick(800);
      assert.equal(status(), `Round ${round + 1} of 5. Wait for the signal.`);
    }
  }

  // (1000 + 250 * 4) / 5 = 400ms average, announced in the status region.
  assert.equal(
    status(),
    "Results. Average 400 milliseconds. Activate to play again.",
  );
  assert.equal(playArea().props["aria-label"], status());

  // Restart from the results screen.
  activate();
  assert.equal(status(), "Round 1 of 5. Wait for the signal.");
});

test("Reaction Test play area has a visible keyboard focus indicator", () => {
  const source = readFileSync(
    new URL("../src/games/ReactionTest/index.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /const SBox = styled\.button`/);
  assert.match(source, /&:focus-visible \{[^}]*outline:/);
});

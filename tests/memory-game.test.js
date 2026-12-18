import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountMemoryGame(t) {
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
            export const state = { score: 0, gameOver: false };
            export const shell = {
              setScore(val) {
                state.score = typeof val === "function" ? val(state.score) : val;
              },
              setGameOver(val) {
                state.gameOver = typeof val === "function" ? val(state.gameOver) : val;
              },
              soundEnabled: false,
            };
            export const useGameShell = () => shell;
          `;
        }
      },
    }],
  });
  t.after(() => server.close());
  const { default: MemoryGame } = await server.ssrLoadModule("/src/games/MemoryGame/index.jsx");
  const { state } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  state.score = 0;
  state.gameOver = false;

  t.mock.timers.enable({ apis: ["setTimeout", "Date"] });
  // Comparator returns 0, so the (stable) shuffle keeps pairs adjacent:
  // Easy deck is [★, ★, ♠, ♠, ♥, ♥, ...].
  t.mock.method(Math, "random", () => 0.5);

  let tree;
  act(() => {
    tree = create(createElement(MemoryGame));
  });
  t.after(() => act(() => tree.unmount()));

  return { tree, state };
}

test("Memory Game cards are keyboard-operable buttons with accessible state that never leaks hidden symbols", async (t) => {
  const { tree } = await mountMemoryGame(t);
  const cards = () => tree.root.findAllByType("button")
    .filter((node) => node.props["aria-label"]?.startsWith("Card "));
  const labels = () => cards().map((card) => card.props["aria-label"]);
  const activate = (index) => act(() => cards()[index].props.onClick());
  const tick = (ms) => act(() => { t.mock.timers.tick(ms); });
  const statValues = () => tree.root.findAllByType("span")
    .map((node) => node.props.children);

  act(() => tree.root.findAllByType("button")
    .find((node) => Array.isArray(node.props.children) && node.props.children[0] === "Easy")
    .props.onClick());

  // Every card is a native, enabled button; face-down names reveal no symbol.
  assert.equal(cards().length, 16);
  cards().forEach((card, index) => {
    assert.equal(card.props.type, "button");
    assert.equal(card.props.disabled, false);
    assert.equal(card.props["aria-pressed"], false);
    assert.equal(card.props["aria-label"], `Card ${index + 1}, face down`);
    assert.equal(card.props.children.props["aria-hidden"], "true");
  });

  // Activating a card (the click Enter/Space dispatch on a native button)
  // flips it and exposes its symbol; the rest stay face down.
  activate(0);
  assert.equal(labels()[0], "Card 1, face up, symbol ★");
  assert.equal(cards()[0].props["aria-pressed"], true);
  assert.equal(cards()[0].props.disabled, false);
  labels().slice(1).forEach((label, index) => {
    assert.equal(label, `Card ${index + 2}, face down`);
  });

  // A non-matching pair counts as a move and flips back face down.
  activate(2);
  assert.equal(labels()[2], "Card 3, face up, symbol ♠");
  assert.equal(statValues()[0], 1);
  tick(1000);
  assert.equal(labels()[0], "Card 1, face down");
  assert.equal(labels()[2], "Card 3, face down");
  assert.equal(cards()[0].props["aria-pressed"], false);
  assert.equal(cards()[2].props["aria-pressed"], false);

  // A matching pair becomes matched, pressed, and disabled; matches update.
  activate(0);
  activate(1);
  tick(400);
  assert.equal(labels()[0], "Card 1, matched, symbol ★");
  assert.equal(labels()[1], "Card 2, matched, symbol ★");
  assert.equal(cards()[0].props["aria-pressed"], true);
  assert.equal(cards()[1].props["aria-pressed"], true);
  assert.equal(cards()[0].props.disabled, true);
  assert.equal(cards()[1].props.disabled, true);
  assert.deepEqual(statValues()[1], [1, "/", 8]);

  // Restart resets every card to an enabled face-down button.
  act(() => tree.root.findAllByType("button")
    .find((node) => node.props.children === "Restart")
    .props.onClick());
  assert.equal(cards().length, 16);
  cards().forEach((card, index) => {
    assert.equal(card.props.disabled, false);
    assert.equal(card.props["aria-pressed"], false);
    assert.equal(card.props["aria-label"], `Card ${index + 1}, face down`);
  });
  assert.equal(statValues()[0], 0);
});

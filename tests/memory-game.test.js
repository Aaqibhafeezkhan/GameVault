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
  // Always choose the last remaining position in Fisher–Yates, so the
  // deck stays in its built order: [★, ★, ♠, ♠, ♥, ♥, ...].
  t.mock.method(Math, "random", () => 1 - Number.EPSILON);

  let tree;
  let focusedNode = null;
  // Cache mocks by key so a card keeps the same host node across renders,
  // like a real DOM button keeps its identity (and focus) when it updates.
  const nodeMocks = new Map();
  act(() => {
    tree = create(createElement(MemoryGame), {
      createNodeMock: (element) => {
        const cacheKey = `${element.type}:${element.key ?? ""}`;
        if (!nodeMocks.has(cacheKey)) {
          nodeMocks.set(cacheKey, {
            focus() { focusedNode = this; },
          });
        }
        return nodeMocks.get(cacheKey);
      },
    });
  });
  t.after(() => act(() => tree.unmount()));

  return { tree, state, getFocusedNode: () => focusedNode };
}

test("Memory Game cards are keyboard-operable buttons with accessible state that never leaks hidden symbols", async (t) => {
  const { tree, getFocusedNode } = await mountMemoryGame(t);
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
    assert.equal(card.props.disabled, undefined);
    assert.equal(card.props["aria-disabled"], false);
    assert.equal(card.props["aria-pressed"], false);
    assert.equal(card.props["aria-label"], `Card ${index + 1}, face down`);
    assert.equal(card.props.children.props["aria-hidden"], "true");
  });

  // Activating a card (the click Enter/Space dispatch on a native button)
  // flips it and exposes its symbol; the rest stay face down.
  activate(0);
  assert.equal(labels()[0], "Card 1, face up, symbol ★");
  assert.equal(cards()[0].props["aria-pressed"], true);
  assert.equal(cards()[0].props.disabled, undefined);
  assert.equal(cards()[0].props["aria-disabled"], false);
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

  // A matching pair becomes matched and pressed, but stays focusable:
  // aria-disabled (not disabled) so resolving a match never drops the
  // keyboard focus from the second card the user just activated.
  activate(0);
  cards()[1].instance.focus();
  const focusedBeforeMatch = getFocusedNode();
  activate(1);
  tick(400);
  assert.equal(labels()[0], "Card 1, matched, symbol ★");
  assert.equal(labels()[1], "Card 2, matched, symbol ★");
  assert.equal(cards()[0].props["aria-pressed"], true);
  assert.equal(cards()[1].props["aria-pressed"], true);
  assert.equal(cards()[0].props.disabled, undefined);
  assert.equal(cards()[1].props.disabled, undefined);
  assert.equal(cards()[0].props["aria-disabled"], true);
  assert.equal(cards()[1].props["aria-disabled"], true);
  assert.deepEqual(statValues()[1], [1, "/", 8]);

  // Focus regression: the matched card the user activated keeps focus
  // (it was never disabled or removed from the tab order), and Tab can
  // continue predictably to the next card.
  assert.equal(getFocusedNode(), focusedBeforeMatch);
  assert.equal(cards()[1].instance, focusedBeforeMatch);
  cards().forEach((card) => {
    assert.equal(card.props.disabled, undefined);
    assert.notEqual(card.props.tabIndex, -1);
  });
  cards()[2].instance.focus();
  assert.equal(getFocusedNode(), cards()[2].instance);

  // Activating a matched card does nothing: canFlipMemoryCard rejects it,
  // so moves and matches are unchanged.
  activate(0);
  activate(1);
  tick(1000);
  assert.equal(labels()[0], "Card 1, matched, symbol ★");
  assert.equal(labels()[1], "Card 2, matched, symbol ★");
  assert.equal(statValues()[0], 2);
  assert.deepEqual(statValues()[1], [1, "/", 8]);

  // Restart resets every card to an enabled face-down button.
  act(() => tree.root.findAllByType("button")
    .find((node) => node.props.children === "Restart")
    .props.onClick());
  assert.equal(cards().length, 16);
  cards().forEach((card, index) => {
    assert.equal(card.props.disabled, undefined);
    assert.equal(card.props["aria-disabled"], false);
    assert.equal(card.props["aria-pressed"], false);
    assert.equal(card.props["aria-label"], `Card ${index + 1}, face down`);
  });
  assert.equal(statValues()[0], 0);
});

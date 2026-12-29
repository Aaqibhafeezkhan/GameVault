import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountWhackAMole(t, options) {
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
  const { default: WhackAMole } = await server.ssrLoadModule("/src/games/WhackAMole/index.jsx");
  const { state } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  state.score = 0;
  state.gameOver = false;

  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"] });
  // useTimer reads a monotonic clock; tie it to the mocked wall clock so
  // tick() advances the countdown (mock timers cannot fake performance.now).
  t.mock.method(performance, "now", () => Date.now());
  let step = 0;
  const rolls = [0, 0.5, 0.99];
  t.mock.method(Math, "random", () => rolls[step++ % rolls.length]);

  let tree;
  act(() => {
    tree = create(createElement(WhackAMole), options);
  });
  t.after(() => act(() => tree.unmount()));

  return { tree, state };
}

test("Whack-a-Mole exposes button semantics, accessible names, inactive state, and keyboard navigation", async (t) => {
  let focusedLabel = null;
  const { tree, state } = await mountWhackAMole(t, {
    createNodeMock: (node) => {
      if (node.type === "button" && node.props["aria-label"]?.startsWith("Hole ")) {
        return { focus() { focusedLabel = node.props["aria-label"]; } };
      }
      return null;
    },
  });

  const startEasy = () => act(() => {
    tree.root.findAllByType("button")
      .find((node) => node.props.children === "Easy")
      .props.onClick();
  });
  const holes = () => tree.root.findAllByType("button")
    .filter((node) => node.props["aria-label"]?.startsWith("Hole "));
  const tick = (ms) => act(() => { t.mock.timers.tick(ms); });

  startEasy();

  assert.equal(holes().length, 9);
  holes().forEach((hole, index) => {
    assert.equal(hole.props.type, "button");
    assert.equal(hole.props.disabled, false);
    assert.equal(hole.props["aria-label"], `Hole ${index + 1}: empty`);
    assert.equal(hole.props.children.props["aria-hidden"], "true");
  });

  // Activating an inactive hole leaves score unchanged.
  act(() => holes()[0].props.onClick());
  assert.equal(state.score, 0);

  // Spawn first mole at Hole 1 (roll 0 -> index 0).
  tick(1200);
  assert.equal(holes()[0].props["aria-label"], "Hole 1: mole active");
  assert.equal(holes()[4].props["aria-label"], "Hole 5: empty");

  // Activating another inactive hole while Hole 1 has a mole does not score.
  act(() => holes()[4].props.onClick());
  assert.equal(state.score, 0);
  assert.equal(holes()[0].props["aria-label"], "Hole 1: mole active");

  // Arrow-key navigation moves focus within the 3x3 grid and clamps at edges.
  const pressArrow = (index, key, extra = {}) => {
    let prevented = false;
    act(() => holes()[index].props.onKeyDown({
      key,
      preventDefault() { prevented = true; },
      ...extra,
    }));
    return prevented;
  };

  assert.equal(pressArrow(0, "ArrowLeft"), true);
  assert.equal(focusedLabel, "Hole 1: mole active");
  assert.equal(pressArrow(0, "ArrowRight"), true);
  assert.equal(focusedLabel, "Hole 2: empty");
  assert.equal(pressArrow(1, "ArrowDown"), true);
  assert.equal(focusedLabel, "Hole 5: empty");
  assert.equal(pressArrow(4, "ArrowUp"), true);
  assert.equal(focusedLabel, "Hole 2: empty");
  assert.equal(pressArrow(1, "ArrowLeft", { ctrlKey: true }), false);
  assert.equal(pressArrow(1, "ArrowLeft", { nativeEvent: { isComposing: true } }), false);
  assert.equal(state.score, 0);

  // Whack the active mole at Hole 1 and ensure a follow-up activation on the empty hole does not score.
  act(() => holes()[0].props.onClick());
  assert.equal(state.score, 1);
  assert.equal(holes()[0].props["aria-label"], "Hole 1: empty");
  act(() => holes()[0].props.onClick());
  assert.equal(state.score, 1);

  // End the round and verify all hole buttons are disabled.
  for (let i = 0; i < 30; i++) tick(1000);
  assert.equal(state.gameOver, true);
  assert.ok(holes().every((hole) => hole.props.disabled === true));
});

test("Hard mode charges one life per unwhacked mole at the current spawn speed", async (t) => {
  const { tree, state } = await mountWhackAMole(t);
  // Consecutive spawns in the same hole still represent different moles.
  t.mock.method(Math, "random", () => 0);
  const tick = (ms) => act(() => { t.mock.timers.tick(ms); });
  const lives = () => tree.root.findAllByType("span")
    .find((node) => typeof node.props.children === "number").props.children;
  const whack = () => act(() => {
    tree.root.findByProps({ "aria-label": "Hole 1: mole active" }).props.onClick();
  });
  act(() => tree.root.findAllByType("button")
    .find((node) => node.props.children === "Hard").props.onClick());

  tick(600); // The first mole is appearing, not expiring.
  assert.equal(lives(), 3);
  tick(600);
  assert.equal(lives(), 2);
  whack();
  for (let i = 1; i < 10; i++) {
    tick(600);
    whack();
  }
  assert.equal(state.score, 10);
  assert.equal(lives(), 2);

  tick(550); // A fresh mole at the accelerated interval.
  tick(549);
  assert.equal(lives(), 2);
  tick(1);
  assert.equal(lives(), 1);
  assert.equal(state.gameOver, false);
  tick(550);
  assert.equal(lives(), 0);
  assert.equal(state.gameOver, true);
  tick(1200);
  assert.equal(lives(), 0);
});

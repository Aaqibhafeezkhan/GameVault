import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("best score can be reset for the current game only, after confirmation", async (t) => {
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const bestKey = "gv_best_Best Reset";
  const historyKey = "gv_history_Best Reset";
  const otherBestKey = "gv_best_Other Game";
  const stored = new Map([
    [bestKey, "80"],
    [otherBestKey, "40"],
    [historyKey, JSON.stringify([{ score: 80, completedAt: 2000 }, { score: 15, completedAt: 1000 }])],
  ]);
  let failRemove = false;
  const callbacks = new Map();
  globalThis.window = {
    addEventListener() {}, removeEventListener() {},
    location: { hash: "#/game/best-reset" },
    localStorage: {
      getItem: (name) => stored.get(name) ?? null,
      setItem: (name, value) => stored.set(name, value),
      removeItem: (name) => {
        if (failRemove) throw new Error("storage blocked");
        stored.delete(name);
      },
    },
  };
  const server = await createServer({
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  let tree;
  t.after(async () => {
    if (tree) act(() => tree.unmount());
    await server.close();
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const { default: GameShell, useGameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  globalThis.document = {
    addEventListener: (name, callback) => callbacks.set(name, callback),
    removeEventListener: (name, callback) => {
      if (callbacks.get(name) === callback) callbacks.delete(name);
    },
  };
  globalThis.HTMLElement = class {};

  let shell;
  function Probe() {
    shell = useGameShell();
    return null;
  }
  const mount = () => create(createElement(MemoryRouter, {
    future: { v7_startTransition: true, v7_relativeSplatPath: true },
  }, createElement(GameShell, { title: "Best Reset" }, createElement(Probe))));
  act(() => { tree = mount(); });

  const button = (label) => tree.root.findAllByType("button")
    .find((node) => node.props["aria-label"] === label || node.props.children === label);
  const press = (label) => act(() => button(label).props.onClick());
  const text = () => JSON.stringify(tree.toJSON());
  const scores = () => tree.root.findAllByType("li").map((item) => item.findByType("strong").props.children);

  assert.equal(shell.best, 80);
  press("Recent runs");
  assert.ok(button("Reset best score"));
  press("Reset best score");
  assert.match(text(), /Reset best score\?/);
  assert.ok(stored.has(bestKey), "nothing is removed before confirming");
  press("Keep best score");
  assert.equal(shell.best, 80);
  assert.ok(stored.has(bestKey));

  press("Reset best score");
  press("Yes, reset it");
  assert.equal(shell.best, 0);
  assert.equal(stored.has(bestKey), false);
  assert.equal(stored.get(otherBestKey), "40", "another game's best score is kept");
  assert.equal(stored.has(historyKey), true, "run history is kept");
  assert.deepEqual(scores(), [80, 15], "recent runs stay visible");
  assert.equal(button("Reset best score"), undefined, "hidden once the best score is zero");
  assert.equal(button("Recent runs").props.disabled, false);

  press("Close");
  assert.equal(shell.modalOpen, false);

  stored.set(bestKey, "80");
  act(() => { tree.unmount(); tree = mount(); });
  assert.equal(shell.best, 80);
  failRemove = true;
  press("Recent runs");
  press("Reset best score");
  press("Yes, reset it");
  assert.match(text(), /Best score could not be reset/);
  assert.equal(shell.best, 80, "the best value is kept when storage fails");
  assert.equal(stored.get(bestKey), "80");
  assert.ok(button("Reset best score"), "the action remains available after a failure");
});

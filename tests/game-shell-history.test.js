import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("recent-runs view pauses the game, lists runs and clears them only after confirmation", async (t) => {
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const key = "gv_history_History Test";
  const stored = new Map([
    ["gv_best_History Test", "80"],
    [key, JSON.stringify([{ score: 80, completedAt: 2000 }, { score: 15, completedAt: 1000 }])],
  ]);
  let blocked = false;
  const callbacks = new Map();
  globalThis.window = {
    addEventListener() {}, removeEventListener() {},
    location: { hash: "#/game/history-test" },
    localStorage: {
      getItem(name) {
        if (blocked) throw new Error("storage blocked");
        return stored.get(name) ?? null;
      },
      setItem: (name, value) => stored.set(name, value),
      removeItem(name) {
        if (blocked) throw new Error("storage blocked");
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
  act(() => {
    tree = create(createElement(MemoryRouter, {
      future: { v7_startTransition: true, v7_relativeSplatPath: true },
    }, createElement(GameShell, { title: "History Test" }, createElement(Probe))));
  });

  const button = (label) => tree.root.findAllByType("button")
    .find((node) => node.props["aria-label"] === label || node.props.children === label);
  const press = (label) => act(() => button(label).props.onClick());
  const escape = () => act(() => callbacks.get("keydown")({ key: "Escape", preventDefault() {} }));
  const scores = () => tree.root.findAllByType("li").map((item) => item.findByType("strong").props.children);
  const text = () => JSON.stringify(tree.toJSON());

  press("Recent runs");
  assert.equal(shell.paused, true);
  assert.equal(shell.modalOpen, true);
  assert.deepEqual(scores(), [80, 15]);
  assert.equal(tree.root.findAllByType("time")[0].props.dateTime, new Date(2000).toISOString());

  press("Export CSV");
  assert.match(text(), /Run history could not be exported/, "the fake document here cannot create a link");
  press("Clear history");
  assert.ok(stored.has(key), "nothing is removed before confirming");
  press("Keep history");
  assert.deepEqual(scores(), [80, 15]);
  press("Clear history");
  escape();
  assert.deepEqual(scores(), [80, 15], "Escape backs out of the confirmation");
  blocked = true;
  press("Clear history");
  press("Yes, clear it");
  assert.ok(stored.has(key), "blocked storage keeps the saved runs");
  assert.match(text(), /Run history could not be cleared/);
  blocked = false;
  press("Clear history");
  press("Yes, clear it");
  assert.equal(stored.has(key), false);
  assert.equal(stored.get("gv_best_History Test"), "80");
  assert.match(text(), /No completed runs yet/);
  assert.equal(button("Clear history"), undefined);
  assert.equal(button("Export CSV"), undefined, "an empty history has nothing to export");

  escape();
  assert.equal(shell.modalOpen, false);
  assert.equal(shell.paused, false);

  blocked = true;
  press("Recent runs");
  assert.match(text(), /Run history is unavailable/);
  press("Close");
  assert.equal(shell.modalOpen, false);
});

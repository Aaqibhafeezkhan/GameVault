import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("GameShell applies queued score updates in order and retains the best score", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { default: GameShell, useGameShell } = await server.ssrLoadModule(
    "/src/components/GameShell/GameShell.jsx",
  );

  const key = "gv_best_Score Test";
  const stored = new Map([[key, "10"]]);
  const listeners = { addEventListener() {}, removeEventListener() {} };
  const previous = { window: globalThis.window, document: globalThis.document };
  globalThis.window = {
    ...listeners,
    localStorage: {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  };
  globalThis.document = listeners;
  let shell;
  function Probe() {
    shell = useGameShell();
    return null;
  }
  const mount = () => create(createElement(MemoryRouter, {
    future: { v7_startTransition: true, v7_relativeSplatPath: true },
  }, createElement(GameShell, { title: "Score Test" }, createElement(Probe))));

  let tree;
  try {
    act(() => { tree = mount(); });
    const setScore = shell.setScore;
    act(() => {
      setScore(4);
      setScore((score) => score + 3);
      setScore((score) => score * 2);
    });
    assert.equal(shell.score, 14);
    assert.equal(shell.best, 14);
    assert.equal(stored.get(key), "14");

    act(() => {
      setScore(20);
      setScore(2);
    });
    assert.equal(shell.score, 2);
    assert.equal(shell.best, 20);
    assert.equal(stored.get(key), "20");

    const restart = tree.root.findAllByType("button").find((node) =>
      node.props["aria-label"] === "Restart game");
    assert.ok(restart);
    act(() => {
      restart.props.onClick();
      setScore((score) => score + 1);
    });
    assert.equal(shell.score, 1);
    assert.equal(shell.best, 20);

    act(() => {
      tree.unmount();
      tree = mount();
    });
    assert.equal(shell.score, 0);
    assert.equal(shell.best, 20);
  } finally {
    if (tree) act(() => tree.unmount());
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

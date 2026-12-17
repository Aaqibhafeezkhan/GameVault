import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter, Routes, Route } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

const gameModule = "virtual:retry-game";

test("retry remounts a crashed game and clears transient shell state without erasing saved scores", async (t) => {
  const server = await createServer({
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "retry-fixture",
      enforce: "pre",
      resolveId(id) {
        if (id === "./games/TicTacToe" || id === gameModule) return "\0" + gameModule;
      },
      load(id) {
        if (id !== "\0" + gameModule) return;
        return `
          import { useState } from "react";
          import { useGameShell } from "/src/components/GameShell/GameShell.jsx";
          export const probe = {};
          export default function RetryFixture() {
            const shell = useGameShell();
            const [position, setPosition] = useState(0);
            const [broken, crash] = useState(false);
            Object.assign(probe, { shell, position, advance: () => setPosition(1), crash: () => crash(true) });
            if (broken || probe.failOnMount) throw new Error("retry test crash");
            return null;
          }
        `;
      },
    }],
  });
  t.after(() => server.close());
  const { GameRoute } = await server.ssrLoadModule("/src/App.jsx");
  const { probe } = await server.ssrLoadModule(gameModule);
  const title = "Retry Test";
  const historyKey = `gv_history_${title}`;
  const bestKey = `gv_best_${title}`;
  const stored = new Map([[bestKey, "80"], [historyKey, '[{"score":80,"completedAt":1000}]']]);
  const callbacks = new Map();
  const globalNames = ["window", "document", "HTMLElement", "HTMLAnchorElement"];
  const previous = Object.fromEntries(globalNames.map(name => [name, globalThis[name]]));
  globalThis.window = {
    addEventListener() {}, removeEventListener() {},
    location: { hash: "#/game/tic-tac-toe" },
    localStorage: {
      getItem: key => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    },
  };
  globalThis.document = {
    addEventListener: (name, callback) => callbacks.set(name, callback),
    removeEventListener: (name, callback) => {
      if (callbacks.get(name) === callback) callbacks.delete(name);
    },
  };
  globalThis.HTMLElement = class {};
  globalThis.HTMLAnchorElement = class {
    getAttribute() { return "#/"; }
    hasAttribute() { return false; }
  };

  let tree;
  const oldError = console.error;
  console.error = (...args) => {
    if (!args.some(arg => String(arg).includes("RetryFixture") || String(arg).includes("retry test crash"))) {
      oldError(...args);
    }
  };
  const retry = () => tree.root.findAllByType("button").find(button => button.props.children === "Try again");
  const shellState = () => {
    const { score, paused, gameOver, modalOpen, best } = probe.shell;
    return { score, paused, gameOver, modalOpen, best, position: probe.position };
  };
  try {
    await act(async () => {
      tree = create(createElement(MemoryRouter, {
        initialEntries: ["/game/tic-tac-toe"],
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(Routes, null,
        createElement(Route, { path: "/game/tic-tac-toe", element: createElement(GameRoute, { game: { slug: "tic-tac-toe", title } }) }),
        createElement(Route, { path: "/", element: createElement("main", null, "Catalog") }),
      )));
      await server.ssrLoadModule(gameModule);
    });
    assert.ok(probe.shell, "lazy game mounted");

    for (const state of ["initial", "scored", "paused", "exit", "game-over"]) {
      act(() => {
        probe.advance();
        if (state !== "initial") probe.shell.setScore(25);
        if (state === "paused") probe.shell.setPaused(true);
        if (state === "game-over") probe.shell.setGameOver(true);
        if (state === "exit") callbacks.get("click")({
          button: 0, composedPath: () => [new HTMLAnchorElement()],
          preventDefault() {}, stopPropagation() {},
        });
      });
      const savedHistory = stored.get(historyKey);
      if (["paused", "exit", "game-over"].includes(state)) assert.equal(probe.shell.modalOpen, true);
      act(() => probe.crash());
      assert.ok(retry(), state);
      act(() => retry().props.onClick());
      assert.deepEqual(shellState(), {
        score: 0, paused: false, gameOver: false, modalOpen: false, best: 80, position: 0,
      }, state);
      assert.equal(stored.get(bestKey), "80", state);
      assert.equal(stored.get(historyKey), savedHistory, state);
    }

    act(() => probe.crash());
    probe.failOnMount = true;
    act(() => retry().props.onClick());
    assert.ok(retry(), "a second crash still has a retry button");
    const back = tree.root.findAllByType("a").find(link => link.props.children === "Back to games");
    assert.ok(back);
    assert.equal(back.props.href, "/");
    act(() => back.props.onClick({ button: 0, preventDefault() {} }));
    assert.equal(retry(), undefined, "Back to games leaves the failed game");
    assert.ok(tree.root.findAllByType("main").some(node => node.props.children === "Catalog"));
  } finally {
    if (tree) act(() => tree.unmount());
    console.error = oldError;
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  }
});

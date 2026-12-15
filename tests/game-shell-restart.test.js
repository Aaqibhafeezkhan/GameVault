import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter, useLocation } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("GameShell can restart a completed Wordle round without leaving its route", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { default: GameShell, useGameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { default: Wordle } = await server.ssrLoadModule("/src/games/Wordle/index.jsx");
  const { WORD_BANK } = await server.ssrLoadModule("/src/utils/wordBank.js");
  const target = WORD_BANK.find((word) => word.length === 5).toUpperCase();
  let shell;
  let pathname;
  function Probe() {
    shell = useGameShell();
    pathname = useLocation().pathname;
    return createElement(Wordle);
  }

  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const random = Math.random;
  const document = new EventTarget();
  const window = new EventTarget();
  const stored = new Map();
  window.localStorage = { getItem: (key) => stored.get(key) ?? null, setItem: (key, val) => stored.set(key, val) };
  Object.assign(globalThis, { window, document, HTMLElement: class {} });
  Math.random = () => 0;
  let tree;
  try {
    act(() => {
      tree = create(createElement(MemoryRouter, {
        initialEntries: ["/game/wordle"],
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(GameShell, { title: "Wordle" }, createElement(Probe))));
    });
    const press = (label) => {
      const button = tree.root.findAllByType("button").find((node) =>
        node.props["aria-label"] === label || node.props.children === label);
      assert.ok(button, `missing ${label} button`);
      act(() => button.props.onClick());
    };
    const winRound = () => {
      for (const letter of target) press(letter);
      press("ENTER");
      assert.equal(shell.gameOver, true);
      assert.equal(shell.score, 600);
    };

    winRound();
    press("Play Again");
    assert.equal(shell.gameOver, false);
    assert.equal(shell.paused, false);
    assert.equal(shell.score, 0);
    assert.equal(shell.best, 600);
    assert.equal(pathname, "/game/wordle");

    winRound();
    press("Play Again");
    press(target[0] === "Q" ? "Z" : "Q");
    press("Restart game");
    assert.equal(pathname, "/game/wordle");
    winRound();
  } finally {
    if (tree) act(() => tree.unmount());
    Math.random = random;
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

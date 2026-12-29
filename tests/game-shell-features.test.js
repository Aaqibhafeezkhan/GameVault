import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createElement, useState } from "react";
import { HashRouter, MemoryRouter, Route, Routes } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("game routes isolate render failures and provide retry and catalog recovery", async () => {
  const app = await read("../src/App.jsx");
  const boundary = await read("../src/components/GameShell/GameErrorBoundary.jsx");
  assert.match(app, /<GameErrorBoundary key=\{game\.slug\} gameTitle=\{game\.title\}>\s*<GameShell\b/);
  assert.match(boundary, /getDerivedStateFromError/);
  assert.match(boundary, /onRetry/);
  assert.match(boundary, /Back to games/);
  assert.match(boundary, /componentDidCatch/);
});

test("global sound preference persists and is applied by the shared sound hook", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  const sound = await read("../src/hooks/useSound.js");
  assert.match(shell, /useLocalStorage\("gv_sound_enabled", true\)/);
  assert.match(shell, /aria-pressed=\{!soundEnabled\}/);
  assert.match(sound, /shellSoundEnabled/);
  assert.match(sound, /if \(!isEnabled\) return/);
});

test("focus-loss pause is configurable, persists, and resumes only an automatic pause", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  assert.match(shell, /useLocalStorage\("gv_pause_on_focus_loss", true\)/);
  assert.match(shell, /aria-label="Pause game when tab is hidden"/);
  assert.match(shell, /if \(!pauseOnFocusLoss\) return undefined/);
  assert.match(shell, /document\.addEventListener\("visibilitychange", handleVisibilityChange\)/);
  assert.match(shell, /if \(!paused && !gameOver\)/);
  assert.match(shell, /autoPausedRef\.current = true/);
  assert.match(shell, /if \(autoPausedRef\.current\)/);
  assert.match(shell, /removeEventListener\("visibilitychange", handleVisibilityChange\)/);
});

test("leaving an active game is confirmed and the dialog supports Escape", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  assert.match(shell, /Leave this game\?/);
  assert.match(shell, /pendingNavigationRef/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.match(shell, /Stay/);
  assert.match(shell, /Leave game/);
  assert.match(shell, /event\.stopPropagation\(\)/);
});

async function mountShellWithHashRouter(t, { entries, index }) {
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const window = new EventTarget();
  const document = new EventTarget();
  document.querySelector = () => null;
  document.querySelectorAll = () => [];
  document.defaultView = window;
  const stored = new Map();
  const goCalls = [];
  let currentIndex = index;
  window.location = {
    pathname: "/",
    search: "",
    hash: entries[currentIndex],
    origin: "http://localhost",
    href: `http://localhost/${entries[currentIndex]}`,
  };
  window.history = {
    get state() { return { idx: currentIndex, key: `entry-${currentIndex}`, usr: null }; },
    get length() { return entries.length; },
    go(delta) {
      const next = Math.min(entries.length - 1, Math.max(0, currentIndex + delta));
      if (next === currentIndex) return;
      goCalls.push(delta);
      currentIndex = next;
      window.location.hash = entries[currentIndex];
      window.dispatchEvent(new Event("popstate"));
    },
    pushState(_state, _title, url) {
      entries.splice(currentIndex + 1, entries.length, url);
      currentIndex += 1;
      window.location.hash = url;
    },
    replaceState(_state, _title, url) {
      if (!url) return;
      entries[currentIndex] = url;
      window.location.hash = url;
    },
  };
  window.document = document;
  window.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
    removeItem: (key) => stored.delete(key),
  };
  Object.assign(globalThis, { window });
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  let tree;
  const cleanup = async () => {
    if (tree) act(() => tree.unmount());
    await server.close();
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  };
  try {
    const { default: GameShell, useGameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
    Object.assign(globalThis, { document, HTMLElement: class {} });
    function Probe() {
      const shell = useGameShell();
      const [rounds, setRounds] = useState(0);
      return createElement("div", null,
        createElement("output", null, `round ${rounds}`),
        createElement("button", { type: "button", onClick: () => setRounds((value) => value + 1) }, "Score point"),
        createElement("button", { type: "button", onClick: () => shell.setGameOver(true) }, "Finish"));
    }
    act(() => {
      tree = create(createElement(HashRouter, {
        window,
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(Routes, null,
        createElement(Route, { path: "/", element: createElement("h1", null, "Home screen") }),
        createElement(Route, {
          path: "/game/test",
          element: createElement(GameShell, { title: "Test game" }, createElement(Probe)),
        }),
        createElement(Route, { path: "/scores", element: createElement("h1", null, "Scores screen") }))));
    });
    t.after(cleanup);
    const traverse = (delta) => {
      currentIndex = Math.min(entries.length - 1, Math.max(0, currentIndex + delta));
      window.location.hash = entries[currentIndex];
      window.dispatchEvent(new Event("popstate"));
    };
    return {
      window,
      tree,
      goCalls,
      traverse,
      get index() { return currentIndex; },
      get hash() { return window.location.hash; },
      text: () => JSON.stringify(tree.toJSON()),
      findButton: (label) => tree.root.findAllByType("button").find((node) => node.props.children === label),
    };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

test("browser Back confirms before leaving and replays Back exactly once after Leave", async (t) => {
  const view = await mountShellWithHashRouter(t, {
    entries: ["#/", "#/game/test", "#/scores"],
    index: 1,
  });
  act(() => view.findButton("Score point").props.onClick());
  assert.match(view.text(), /round 1/);

  act(() => view.traverse(-1));
  assert.match(view.text(), /Leave this game\?/);
  assert.equal(view.index, 1, "Back was restored while asking");
  assert.equal(view.hash, "#/game/test");
  assert.deepEqual(view.goCalls, [1], "restoring Back uses history.go(+1)");

  act(() => view.findButton("Stay").props.onClick());
  assert.doesNotMatch(view.text(), /Leave this game\?/);
  assert.equal(view.index, 1);
  assert.equal(view.hash, "#/game/test");
  assert.match(view.text(), /round 1/, "the active round survived Stay");
  assert.deepEqual(view.goCalls, [1]);

  act(() => view.traverse(-1));
  assert.match(view.text(), /Leave this game\?/);
  act(() => view.findButton("Leave game").props.onClick());
  assert.equal(view.index, 0, "Leave completes the intended Back navigation");
  assert.equal(view.hash, "#/");
  assert.match(view.text(), /Home screen/);
  assert.equal(view.goCalls.filter((delta) => delta === -1).length, 1, "Back is replayed once");
  assert.equal(view.goCalls.filter((delta) => delta === 1).length, 2, "each prompt restored history once");
});

test("browser Forward confirms before leaving and replays Forward exactly once after Leave", async (t) => {
  const view = await mountShellWithHashRouter(t, {
    entries: ["#/", "#/game/test", "#/scores"],
    index: 1,
  });

  act(() => view.traverse(1));
  assert.match(view.text(), /Leave this game\?/);
  assert.equal(view.index, 1, "Forward was restored while asking");
  assert.equal(view.hash, "#/game/test");
  assert.deepEqual(view.goCalls, [-1], "restoring Forward uses history.go(-1)");

  act(() => view.findButton("Stay").props.onClick());
  assert.doesNotMatch(view.text(), /Leave this game\?/);
  assert.equal(view.index, 1);
  assert.equal(view.hash, "#/game/test");
  assert.deepEqual(view.goCalls, [-1]);

  act(() => view.traverse(1));
  assert.match(view.text(), /Leave this game\?/);
  act(() => view.findButton("Leave game").props.onClick());
  assert.equal(view.index, 2, "Leave completes the intended Forward navigation");
  assert.equal(view.hash, "#/scores");
  assert.match(view.text(), /Scores screen/);
  assert.equal(view.goCalls.filter((delta) => delta === 1).length, 1, "Forward is replayed once");
  assert.equal(view.goCalls.filter((delta) => delta === -1).length, 2, "each prompt restored history once");
});

for (const [direction, target] of [[-1, "Home screen"], [1, "Scores screen"]]) {
  const label = direction === -1 ? "Back" : "Forward";
  test(`completed games skip ${label} confirmation`, async (t) => {
    const view = await mountShellWithHashRouter(t, {
      entries: ["#/", "#/game/test", "#/scores"],
      index: 1,
    });
    act(() => view.findButton("Finish").props.onClick());
    assert.match(view.text(), /Game Over/);

    act(() => view.traverse(direction));
    assert.match(view.text(), new RegExp(target));
    assert.doesNotMatch(view.text(), /Leave this game\?/);
    assert.equal(view.hash, direction === -1 ? "#/" : "#/scores");
    assert.deepEqual(view.goCalls, [], "no confirmation or history replay was needed");
  });
}

for (const [initialTitle, pressedTitle, initialIcon, pressedIcon] of [
  ["Mute", "Unmute", "🔊", "🔇"],
  ["Pause", "Resume", "⏸", "▶"],
]) {
  test(`${initialTitle} keeps the same accessible name after toggling`, async (t) => {
    const server = await createServer({
      server: { middlewareMode: true, hmr: false },
      appType: "custom",
      ssr: { noExternal: ["styled-components"] },
    });
    t.after(() => server.close());
    const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
    const previous = { window: globalThis.window, document: globalThis.document };
    const window = new EventTarget();
    window.AudioContext = class {};
    const stored = new Map();
    window.localStorage = {
      getItem: (key) => stored.get(key) ?? null,
      setItem: (key, value) => stored.set(key, value),
    };
    Object.assign(globalThis, { window, document: new EventTarget() });
    let tree;
    try {
      act(() => {
        tree = create(createElement(MemoryRouter, {
          future: { v7_startTransition: true, v7_relativeSplatPath: true },
        }, createElement(GameShell, { title: "Test game" })));
      });
      const button = (title) => tree.root.findAllByType("button").find((node) => node.props.title === title);
      const initial = button(initialTitle);
      assert.ok(initial);
      const name = initial.props["aria-label"];
      assert.ok(name);
      assert.equal(initial.props["aria-pressed"], false);
      assert.equal(initial.props.children, initialIcon);
      act(() => initial.props.onClick());

      const pressed = button(pressedTitle);
      assert.ok(pressed);
      assert.equal(pressed.props["aria-pressed"], true);
      assert.equal(pressed.props["aria-label"], name);
      assert.equal(pressed.props.children, pressedIcon);
      if (initialTitle === "Mute") assert.equal(stored.get("gv_sound_enabled"), "false");
    } finally {
      if (tree) act(() => tree.unmount());
      for (const [key, value] of Object.entries(previous)) {
        if (value === undefined) delete globalThis[key];
        else globalThis[key] = value;
      }
    }
  });
}

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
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

test("browser history navigation is guarded before the route changes", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  assert.match(shell, /addEventListener\("popstate"/);
  assert.match(shell, /event\.stopImmediatePropagation/);
  assert.match(shell, /pendingHistoryDeltaRef/);
  assert.match(shell, /window\.history\.go\(-delta\)/);
  assert.match(shell, /window\.history\.go\(historyDelta\)/);
  assert.match(shell, /if \(gameOverRef\.current\)/);
});

test("browser Back can be cancelled with Stay or completed once with Leave", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const previous = { window: globalThis.window, document: globalThis.document };
  const window = new EventTarget();
  const entries = [{ hash: "#/" }, { hash: "#/game/test" }];
  let index = 1;
  const goCalls = [];
  window.location = { hash: entries[index].hash };
  window.history = {
    get state() { return { idx: index }; },
    go(delta) {
      goCalls.push(delta);
      index += delta;
      window.location.hash = entries[index].hash;
      window.dispatchEvent(new Event("popstate"));
    },
    replaceState(_state, _title, url) { window.location.hash = url; },
  };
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
        initialEntries: ["/game/test"],
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(GameShell, { title: "Test game" })));
    });
    const pressBack = () => {
      index = 0;
      window.location.hash = entries[0].hash;
      window.dispatchEvent(new Event("popstate"));
    };
    const findButton = (label) => tree.root.findAllByType("button").find((node) => node.props.children === label);

    act(pressBack);
    assert.match(JSON.stringify(tree.toJSON()), /Leave this game\?/);
    assert.equal(index, 1, "back navigation was restored while asking");
    assert.equal(window.location.hash, "#/game/test");
    act(() => findButton("Stay").props.onClick());
    assert.doesNotMatch(JSON.stringify(tree.toJSON()), /Leave this game\?/);
    assert.equal(index, 1);
    assert.equal(window.location.hash, "#/game/test");

    act(pressBack);
    act(() => findButton("Leave game").props.onClick());
    assert.equal(index, 0, "Leave completes the intended Back navigation");
    assert.equal(window.location.hash, "#/");
    assert.equal(goCalls.filter((delta) => delta === -1).length, 1, "Leave navigates back exactly once");
  } finally {
    if (tree) act(() => tree.unmount());
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[key];
      else globalThis[key] = value;
    }
  }
});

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

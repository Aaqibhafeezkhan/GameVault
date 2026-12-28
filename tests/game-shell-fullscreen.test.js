import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountShell({ fullscreenEnabled, requestFullscreen, shellNode }) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const previous = { window: globalThis.window, document: globalThis.document };
  const window = new EventTarget();
  window.AudioContext = class {};
  const stored = new Map();
  window.localStorage = {
    getItem: (key) => stored.get(key) ?? null,
    setItem: (key, value) => stored.set(key, value),
  };
  const document = new EventTarget();
  document.fullscreenEnabled = fullscreenEnabled;
  document.fullscreenElement = null;
  document.exitFullscreen = () => {
    document.exitFullscreenCalls = (document.exitFullscreenCalls ?? 0) + 1;
    document.fullscreenElement = null;
    return Promise.resolve();
  };
  Object.assign(globalThis, { window, document });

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
    act(() => {
      tree = create(
        createElement(
          MemoryRouter,
          { future: { v7_startTransition: true, v7_relativeSplatPath: true } },
          createElement(GameShell, { title: "Test game" }),
        ),
        {
          createNodeMock: (element) => {
            if (element.type !== "main") return null;
            const node = shellNode ?? {};
            if (requestFullscreen) node.requestFullscreen = requestFullscreen;
            return node;
          },
        },
      );
    });
    const findButton = () => tree.root.findAllByType("button").find((node) => node.props["aria-label"] === "Toggle fullscreen");
    return { tree, document, findButton, cleanup };
  } catch (error) {
    await cleanup();
    throw error;
  }
}

test("the Fullscreen control is disabled when the browser does not support the Fullscreen API", async (t) => {
  const { findButton, cleanup } = await mountShell({ fullscreenEnabled: false });
  t.after(cleanup);
  const button = findButton();
  assert.ok(button, "a Fullscreen control is rendered");
  assert.equal(button.props.disabled, true);
  assert.equal(button.props.title, "Fullscreen is unavailable in this browser");
  assert.equal(button.props["aria-pressed"], false);
});

test("entering fullscreen requests it on the game shell element", async (t) => {
  const shellNode = {};
  let requestCalls = 0;
  const { tree, findButton, cleanup } = await mountShell({
    fullscreenEnabled: true,
    shellNode,
    requestFullscreen: () => {
      requestCalls += 1;
      globalThis.document.fullscreenElement = shellNode;
      return Promise.resolve();
    },
  });
  t.after(cleanup);

  const before = findButton();
  assert.equal(before.props.disabled, false);
  assert.equal(before.props.title, "Enter fullscreen");
  assert.equal(before.props["aria-pressed"], false);

  await act(async () => {
    before.props.onClick();
    await Promise.resolve();
  });
  assert.equal(requestCalls, 1);

  await act(async () => {
    globalThis.document.dispatchEvent(new Event("fullscreenchange"));
  });
  const after = findButton();
  assert.equal(after.props["aria-pressed"], true);
  assert.equal(after.props.title, "Exit fullscreen");
  assert.equal(after.props.children, "⤡");
  void tree;
});

test("a rejected fullscreen request is handled without crashing or changing state", async (t) => {
  const { findButton, cleanup } = await mountShell({
    fullscreenEnabled: true,
    requestFullscreen: () => Promise.reject(new Error("denied by the browser")),
  });
  t.after(cleanup);

  const button = findButton();
  await act(async () => {
    button.props.onClick();
    await Promise.resolve();
    await Promise.resolve();
  });

  const after = findButton();
  assert.equal(after.props["aria-pressed"], false, "a rejected request leaves the control reflecting reality");
  assert.equal(after.props.title, "Enter fullscreen");
});

test("Escape and other external exits are reflected through fullscreenchange", async (t) => {
  const shellNode = {};
  const { findButton, cleanup } = await mountShell({
    fullscreenEnabled: true,
    shellNode,
    requestFullscreen: () => {
      globalThis.document.fullscreenElement = shellNode;
      return Promise.resolve();
    },
  });
  t.after(cleanup);

  await act(async () => {
    findButton().props.onClick();
    await Promise.resolve();
  });
  await act(async () => {
    globalThis.document.dispatchEvent(new Event("fullscreenchange"));
  });
  assert.equal(findButton().props["aria-pressed"], true);

  // The browser itself exits fullscreen (Escape key, or an external UI action),
  // which only ever reaches the page through a fullscreenchange event.
  await act(async () => {
    globalThis.document.fullscreenElement = null;
    globalThis.document.dispatchEvent(new Event("fullscreenchange"));
  });
  const after = findButton();
  assert.equal(after.props["aria-pressed"], false);
  assert.equal(after.props.title, "Enter fullscreen");
});

test("unmounting while fullscreen exits fullscreen and stops listening", async (t) => {
  const shellNode = {};
  const { tree, document, findButton, cleanup } = await mountShell({
    fullscreenEnabled: true,
    shellNode,
    requestFullscreen: () => {
      document.fullscreenElement = shellNode;
      return Promise.resolve();
    },
  });

  await act(async () => {
    findButton().props.onClick();
    await Promise.resolve();
  });
  await act(async () => {
    document.dispatchEvent(new Event("fullscreenchange"));
  });
  assert.equal(findButton().props["aria-pressed"], true);

  act(() => tree.unmount());
  assert.equal(document.exitFullscreenCalls, 1, "unmounting while fullscreen releases it");

  // The listener was removed on cleanup, so a later event must not throw.
  assert.doesNotThrow(() => document.dispatchEvent(new Event("fullscreenchange")));

  await cleanup();
});

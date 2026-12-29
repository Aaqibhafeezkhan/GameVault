import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function mountVirtualPet(t) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [
      {
        name: "virtual-pet-shell",
        enforce: "pre",
        load(id) {
          if (id.endsWith("/GameShell/GameShell.jsx")) {
            return `
              export const shell = { paused: false, setScore() {} };
              export const useGameShell = () => shell;
            `;
          }
        },
      },
    ],
  });
  t.after(() => server.close());

  const { default: VirtualPet } = await server.ssrLoadModule("/src/games/VirtualPet/index.jsx");
  const initial = { name: "Berry", hunger: 70, happiness: 70, energy: 70, lastSaved: 0 };
  const storage = new Map([["gv_virtual_pet", JSON.stringify(initial)]]);
  globalThis.window = {
    localStorage: {
      getItem: (key) => storage.get(key) ?? null,
      setItem: (key, value) => storage.set(key, value),
    },
  };
  t.after(() => {
    delete globalThis.window;
  });

  t.mock.timers.enable({ apis: ["setInterval", "setTimeout", "Date"], now: 55_000 });
  const clearTimeoutSpy = t.mock.method(globalThis, "clearTimeout");

  let tree;
  act(() => {
    tree = create(createElement(VirtualPet));
  });
  const unmount = () => act(() => tree.unmount());
  t.after(() => {
    if (tree) unmount();
  });

  const tick = (ms) => act(() => t.mock.timers.tick(ms));
  const button = (label) =>
    tree.root.findAll((node) => node.type === "button" && node.children.join("").includes(label))[0];
  const click = (label) => act(() => button(label).props.onClick({}));
  const hasLabel = (emoji) =>
    tree.root.findAll((node) => Array.isArray(node.children) && node.children.includes(emoji)).length > 0;

  return { tick, click, button, hasLabel, unmount, clearTimeoutSpy };
}

test("a newer pet action keeps its animation for its full 600 ms", async (t) => {
  const pet = await mountVirtualPet(t);

  pet.click("Feed");
  assert.equal(pet.hasLabel("😋"), true, "Feed shows its animation immediately");

  pet.tick(400);
  assert.equal(pet.hasLabel("😋"), true, "Feed is still visible 400 ms in");

  // Play arrives before Feed's 600 ms finishes; Feed's old timeout must not clear Play.
  pet.click("Play");
  assert.equal(pet.hasLabel("🎉"), true, "Play replaces the Feed animation");
  assert.equal(pet.hasLabel("😋"), false);

  pet.tick(400);
  assert.equal(pet.hasLabel("🎉"), true, "Play is still visible 400 ms in (past Feed's old 600 ms)");
  pet.tick(199);
  assert.equal(pet.hasLabel("🎉"), true, "Play is still visible at 599 ms");
  pet.tick(1);
  assert.equal(pet.hasLabel("🎉"), false, "Play clears after its own 600 ms");
});

test("unmount clears the pending action timeout", async (t) => {
  const pet = await mountVirtualPet(t);

  pet.click("Sleep");
  assert.equal(pet.hasLabel("💤"), true);

  const before = pet.clearTimeoutSpy.mock.callCount();
  pet.unmount();
  const cleared = pet.clearTimeoutSpy.mock.calls.slice(before).map((call) => call.arguments[0]);
  assert.equal(cleared.length, 1, "unmount clears exactly one pending timeout");
  assert.notEqual(cleared[0], undefined, "clearTimeout receives the pending timer handle");

  // Advancing past 600 ms after unmount must not run the cleared callback.
  assert.doesNotThrow(() => pet.tick(1_000));
});

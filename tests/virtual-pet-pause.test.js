import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

test("Virtual Pet excludes paused time without losing offline or active time", async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
    plugins: [{
      name: "virtual-pet-shell",
      enforce: "pre",
      load(id) {
        if (id.endsWith("/GameShell/GameShell.jsx")) {
          return `
            export const scores = [];
            export const shell = { paused: false, setScore: value => scores.push(value) };
            export const useGameShell = () => shell;
          `;
        }
      },
    }],
  });
  t.after(() => server.close());
  const { default: VirtualPet } = await server.ssrLoadModule("/src/games/VirtualPet/index.jsx");
  const { scores, shell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const initial = { name: "Berry", hunger: 70, happiness: 70, energy: 70, lastSaved: 0 };
  const storage = new Map([["gv_virtual_pet", JSON.stringify(initial)]]);
  const saved = () => JSON.parse(storage.get("gv_virtual_pet"));
  globalThis.window = { localStorage: {
    getItem: key => storage.get(key) ?? null,
    setItem: (key, value) => storage.set(key, value),
  } };
  t.after(() => { delete globalThis.window; });

  t.mock.timers.enable({ apis: ["setInterval", "Date"], now: 55_000 });
  let tree;
  act(() => { tree = create(createElement(VirtualPet)); });
  t.after(() => act(() => tree.unmount()));
  const tick = ms => act(() => { t.mock.timers.tick(ms); });
  const pause = paused => {
    shell.paused = paused;
    act(() => tree.update(createElement(VirtualPet)));
  };

  tick(2_000);
  pause(true);
  tick(60_000);
  assert.deepEqual(saved(), initial);
  assert.deepEqual(scores, []);

  pause(false);
  tick(2_999);
  assert.deepEqual(scores, []);
  tick(1);
  // 55 seconds offline, two active seconds before pause, three after.
  assert.deepEqual(saved(), { ...initial, hunger: 68, happiness: 69, energy: 68.5, lastSaved: 120_000 });
  assert.deepEqual(scores, [69]);

  const before = saved();
  pause(true);
  tick(90_000);
  assert.deepEqual(saved(), before);
  assert.deepEqual(scores, [69]);
  pause(false);
  tick(3_000);
  assert.equal(saved().hunger, 67.9);
  assert.deepEqual(scores, [69, 68]);
});

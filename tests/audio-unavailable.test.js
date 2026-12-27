import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

const NOTE = "Sound unavailable";
const TITLE = "Sound is unavailable in this browser";

async function mountShell(t, audio) {
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const stored = new Map();
  globalThis.window = {
    ...audio,
    addEventListener() {}, removeEventListener() {},
    location: { hash: "#/game/audio-test" },
    localStorage: { getItem: (key) => stored.get(key) ?? null, setItem: (key, value) => stored.set(key, value) },
  };
  const server = await createServer({
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  let tree;
  const unmount = () => {
    if (tree) act(() => tree.unmount());
    tree = null;
  };
  t.after(async () => {
    unmount();
    await server.close();
    for (const [name, value] of Object.entries(previous)) {
      if (value === undefined) delete globalThis[name];
      else globalThis[name] = value;
    }
  });
  const { default: GameShell } = await server.ssrLoadModule("/src/components/GameShell/GameShell.jsx");
  const { useSound } = await server.ssrLoadModule("/src/hooks/useSound.js");
  globalThis.document = { addEventListener() {}, removeEventListener() {} };
  globalThis.HTMLElement = class {};

  const sounds = [];
  function Probe({ index }) {
    sounds[index] = useSound();
    return null;
  }
  const mount = () => {
    unmount();
    act(() => {
      tree = create(createElement(MemoryRouter, {
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(GameShell, { title: "Audio Test" },
        createElement(Probe, { index: 0 }), createElement(Probe, { index: 1 }))));
    });
  };
  mount();
  const control = (type, label) => tree.root.findAll((node) => node.type === type && node.props["aria-label"] === label)[0].props;
  return {
    stored,
    sounds,
    mount,
    mute: () => control("button", "Mute sound"),
    slider: () => control("input", "Master volume"),
    notes: () => tree.root.findAll((node) => typeof node.type === "string" && node.children[0] === NOTE).map((node) => node.children.join("")),
  };
}

function throwingAudioContext() {
  const calls = { count: 0 };
  class ThrowingAudioContext {
    constructor() {
      calls.count += 1;
      throw new Error("no audio device");
    }
  }
  return { calls, ThrowingAudioContext };
}

test("a browser without Web Audio shows that sound is unavailable and keeps the saved settings", async (t) => {
  const shell = await mountShell(t, {});

  assert.deepEqual(shell.notes(), [NOTE]);
  assert.equal(shell.mute().disabled, true);
  assert.equal(shell.mute().title, TITLE);
  assert.equal(shell.mute().children, "🔇");
  assert.equal(shell.slider().disabled, true);

  act(() => {
    shell.sounds[0].playClick();
    shell.sounds[0].playSuccess();
    shell.sounds[1].playFail();
  });
  assert.deepEqual(shell.notes(), [NOTE]);
  assert.deepEqual([...shell.stored.keys()], []);
});

test("a constructor that throws is tried once per game and then reported", async (t) => {
  const { calls, ThrowingAudioContext } = throwingAudioContext();
  const shell = await mountShell(t, { AudioContext: ThrowingAudioContext });

  assert.deepEqual(shell.notes(), []);
  assert.equal(shell.mute().disabled, false);
  assert.equal(shell.slider().disabled, false);
  assert.equal(calls.count, 0, "no context before the first tone");
  const { playTone } = shell.sounds[0];

  act(() => {
    shell.sounds[0].playTone(440, 0.1);
    shell.sounds[0].playTone(440, 0.1);
  });
  assert.equal(calls.count, 1);
  assert.deepEqual(shell.notes(), [NOTE]);
  assert.equal(shell.mute().disabled, true);
  assert.equal(shell.slider().disabled, true);
  assert.equal(shell.sounds[0].playTone, playTone, "effects that use playTone must not run again");

  act(() => shell.sounds[1].playTone(440, 0.1));
  assert.equal(calls.count, 1, "other hooks in the game do not try either");
  assert.deepEqual([...shell.stored.keys()], []);

  shell.mount();
  assert.deepEqual(shell.notes(), [], "the next game may try again");
});

test("useSound outside a shell stops after one failed attempt", async (t) => {
  const { calls, ThrowingAudioContext } = throwingAudioContext();
  const previousWindow = globalThis.window;
  globalThis.window = { webkitAudioContext: ThrowingAudioContext };
  const server = await createServer({
    logLevel: "silent",
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  let sound;
  let tree;
  t.after(async () => {
    act(() => tree.unmount());
    await server.close();
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  const { useSound } = await server.ssrLoadModule("/src/hooks/useSound.js");
  function Probe() {
    sound = useSound();
    return null;
  }
  act(() => { tree = create(createElement(Probe)); });

  sound.playClick();
  sound.playClick();
  assert.equal(calls.count, 1);
});

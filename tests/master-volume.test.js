import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { MemoryRouter } from "react-router-dom";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";
import { normalizeVolume } from "../src/utils/volume.js";

test("volume is kept between 0 and 100 and falls back to 100 when it is not a number", () => {
  assert.deepEqual([0, 45, 100, -5, 250, 12.4].map(normalizeVolume), [0, 45, 100, 0, 100, 12]);
  for (const value of [undefined, null, "50", NaN, Infinity, true, {}, []]) {
    assert.equal(normalizeVolume(value), 100);
  }
});

test("master volume scales tones, persists, and is independent of mute", async (t) => {
  const previous = { window: globalThis.window, document: globalThis.document, HTMLElement: globalThis.HTMLElement };
  const stored = new Map();
  const gains = [];
  let contexts = 0;
  let audio;
  let resume;
  class FakeAudioContext {
    constructor() { contexts += 1; this.currentTime = 0; audio = this; }
    resume() {
      return new Promise((resolve) => { resume = () => { this.state = "running"; resolve(); }; });
    }
    createOscillator() {
      return { frequency: { setValueAtTime() {} }, connect() {}, start() {}, stop() {} };
    }
    createGain() {
      return {
        gain: { setValueAtTime: (value) => gains.push(value), exponentialRampToValueAtTime() {} },
        connect() {},
      };
    }
  }
  globalThis.window = {
    AudioContext: FakeAudioContext,
    addEventListener() {}, removeEventListener() {},
    location: { hash: "#/game/volume-test" },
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

  let sound;
  function Probe() {
    sound = useSound();
    return null;
  }
  const mount = () => {
    unmount();
    act(() => {
      tree = create(createElement(MemoryRouter, {
        future: { v7_startTransition: true, v7_relativeSplatPath: true },
      }, createElement(GameShell, { title: "Volume Test" }, createElement(Probe))));
    });
  };
  const slider = () => tree.root.findAll((node) => node.type === "input" && node.props["aria-label"] === "Master volume")[0].props;
  const setVolume = (valueAsNumber) => act(() => slider().onChange({ target: { valueAsNumber } }));
  const toggleMute = () => act(() => tree.root.findAll((node) => node.type === "button" && node.props["aria-label"] === "Mute sound")[0].props.onClick());
  const playedGains = () => {
    gains.length = 0;
    sound.playTone(440, 0.1);
    return [...gains];
  };

  mount();
  assert.equal(slider().value, 100);
  assert.equal(slider()["aria-valuetext"], "100%");
  assert.deepEqual(playedGains(), [0.12], "the default sounds as before");

  setVolume(50);
  assert.deepEqual(playedGains(), [0.06]);
  assert.equal(stored.get("gv_master_volume"), "50");
  setVolume(0);
  assert.deepEqual(playedGains(), [], "zero is silent");
  assert.equal(stored.has("gv_sound_enabled"), false, "zero volume does not mute");

  setVolume(25);
  assert.deepEqual(playedGains(), [0.03]);
  assert.equal(contexts, 1, "all tones share one AudioContext");

  toggleMute();
  assert.deepEqual(playedGains(), []);
  assert.equal(slider().value, 25, "muting keeps the volume");
  setVolume(75);
  assert.deepEqual(playedGains(), [], "changing the volume does not unmute");
  toggleMute();
  assert.deepEqual(playedGains(), [0.09]);

  for (const [volume, expected] of [[50, [0.06]], [0, []]]) {
    setVolume(75);
    audio.state = "suspended";
    assert.deepEqual(playedGains(), []);
    setVolume(volume);
    resume();
    await new Promise((resolve) => setImmediate(resolve));
    assert.deepEqual(gains, expected, "a tone that waited for the browser uses the volume it starts with");
  }
  setVolume(75);

  mount();
  assert.equal(slider().value, 75, "the volume is restored");
  for (const [raw, expected] of [["oops", 100], ['"20"', 100], ["null", 100], ["-10", 0], ["900", 100]]) {
    stored.set("gv_master_volume", raw);
    mount();
    assert.equal(slider().value, expected, raw);
  }
});

import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { createServer } from "vite";

async function loadUseSound(t) {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: "custom",
    ssr: { noExternal: ["styled-components"] },
  });
  t.after(() => server.close());
  const { useSound } = await server.ssrLoadModule("/src/hooks/useSound.js");
  return useSound;
}

function installFakeAudioContext(t, { closeImpl } = {}) {
  const played = [];
  const closeCalls = [];
  let created = 0;
  class FakeAudioContext {
    constructor() {
      created += 1;
      this.currentTime = 0;
      this.destination = {};
      this.state = "running";
      this.close = () => {
        closeCalls.push(this);
        if (closeImpl) return closeImpl(this);
        this.state = "closed";
        return Promise.resolve();
      };
    }
    createOscillator() {
      const osc = {
        type: "sine",
        frequency: {
          setValueAtTime: (frequency) => {
            osc.frequencyValue = frequency;
          },
        },
        connect() {},
        start() {
          played.push(osc.frequencyValue);
        },
        stop() {},
      };
      return osc;
    }
    createGain() {
      return {
        gain: {
          setValueAtTime() {},
          exponentialRampToValueAtTime() {},
        },
        connect() {},
      };
    }
  }
  const previousWindow = globalThis.window;
  globalThis.window = { AudioContext: FakeAudioContext };
  t.after(() => {
    if (previousWindow === undefined) delete globalThis.window;
    else globalThis.window = previousWindow;
  });
  return { played, closeCalls, getCreated: () => created };
}

function mountSound(t, useSound, enabled = true) {
  let sound;
  function SoundHarness({ enabled: enabledProp }) {
    sound = useSound(enabledProp);
    return null;
  }
  let tree;
  act(() => {
    tree = create(createElement(SoundHarness, { enabled }));
  });
  let mounted = true;
  const unmount = () => {
    if (!mounted) return;
    act(() => tree.unmount());
    mounted = false;
  };
  t.after(unmount);
  return {
    get sound() {
      return sound;
    },
    setEnabled(next) {
      act(() => tree.update(createElement(SoundHarness, { enabled: next })));
    },
    unmount,
  };
}

test("useSound plays every queued success note while sound stays enabled", async (t) => {
  const useSound = await loadUseSound(t);
  const { played } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playSuccess());
  assert.deepEqual(played, [523]);

  t.mock.timers.tick(100);
  assert.deepEqual(played, [523, 659]);

  t.mock.timers.tick(100);
  assert.deepEqual(played, [523, 659, 784]);
});

test("useSound cancels queued success notes when muted mid-sequence", async (t) => {
  const useSound = await loadUseSound(t);
  const { played } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playSuccess());
  assert.deepEqual(played, [523]);

  hook.setEnabled(false);
  t.mock.timers.tick(500);

  assert.deepEqual(played, [523]);
});

test("useSound cancels the queued failure note when muted mid-sequence", async (t) => {
  const useSound = await loadUseSound(t);
  const { played } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playFail());
  assert.deepEqual(played, [300]);

  hook.setEnabled(false);
  t.mock.timers.tick(500);

  assert.deepEqual(played, [300]);
});

test("useSound cancels queued notes when the hook unmounts", async (t) => {
  const useSound = await loadUseSound(t);
  const { played } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playSuccess());
  assert.deepEqual(played, [523]);

  hook.unmount();
  t.mock.timers.tick(500);

  assert.deepEqual(played, [523]);
});

test("useSound plays the full failure sequence while enabled and nothing while muted", async (t) => {
  const useSound = await loadUseSound(t);
  const { played } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playFail());
  t.mock.timers.tick(150);
  assert.deepEqual(played, [300, 220]);

  hook.setEnabled(false);
  act(() => hook.sound.playSuccess());
  act(() => hook.sound.playClick());
  t.mock.timers.tick(500);
  assert.deepEqual(played, [300, 220]);
});

test("useSound does not create or close an AudioContext when unmounted before playback", async (t) => {
  const useSound = await loadUseSound(t);
  const { played, closeCalls, getCreated } = installFakeAudioContext(t);
  const hook = mountSound(t, useSound);

  hook.unmount();

  assert.equal(getCreated(), 0);
  assert.equal(closeCalls.length, 0);
  assert.deepEqual(played, []);
});

test("useSound closes the AudioContext on unmount after playback", async (t) => {
  const useSound = await loadUseSound(t);
  const { played, closeCalls, getCreated } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playSuccess());
  assert.deepEqual(played, [523]);
  assert.equal(getCreated(), 1);

  hook.unmount();
  t.mock.timers.tick(500);

  assert.deepEqual(played, [523]);
  assert.equal(closeCalls.length, 1);
  assert.equal(closeCalls[0].state, "closed");
});

test("useSound does not close the AudioContext when muted without unmounting", async (t) => {
  const useSound = await loadUseSound(t);
  const { played, closeCalls, getCreated } = installFakeAudioContext(t);
  t.mock.timers.enable({ apis: ["setTimeout"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playSuccess());
  assert.deepEqual(played, [523]);

  hook.setEnabled(false);
  t.mock.timers.tick(500);

  assert.deepEqual(played, [523]);
  assert.equal(getCreated(), 1);
  assert.equal(closeCalls.length, 0);
});

test("useSound swallows asynchronous AudioContext.close rejections on unmount", async (t) => {
  const useSound = await loadUseSound(t);
  const unhandled = [];
  const onUnhandled = (reason) => {
    unhandled.push(reason);
  };
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));

  const { played, closeCalls } = installFakeAudioContext(t, {
    closeImpl(ctx) {
      return Promise.reject(new Error("close failed")).finally(() => {
        ctx.state = "closed";
      });
    },
  });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playClick());
  assert.deepEqual(played, [800]);

  hook.unmount();
  await new Promise((resolve) => setImmediate(resolve));
  await new Promise((resolve) => setImmediate(resolve));

  assert.equal(closeCalls.length, 1);
  assert.deepEqual(unhandled, []);
});

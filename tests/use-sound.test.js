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

function installFakeAudioContext(t, { closeImpl, state = "running", resumeImpl } = {}) {
  const played = [];
  const contexts = [];
  let resumeCalls = 0;
  const closeCalls = [];
  let created = 0;
  class FakeAudioContext {
    constructor() {
      created += 1;
      this.currentTime = 0;
      this.destination = {};
      this.state = state;
      contexts.push(this);
      this.resume = () => {
        resumeCalls += 1;
        if (resumeImpl) return resumeImpl(this);
        return Promise.resolve().then(() => {
          this.state = "running";
        });
      };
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
  return { played, contexts, closeCalls, getCreated: () => created, getResumeCalls: () => resumeCalls };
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

const settle = () => new Promise((resolve) => setImmediate(resolve));

test("useSound starts a tone at once and does not resume a running context", async (t) => {
  const useSound = await loadUseSound(t);
  const { played, getResumeCalls } = installFakeAudioContext(t);
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playClick());

  assert.deepEqual(played, [800]);
  assert.equal(getResumeCalls(), 0);
});

for (const state of ["suspended", "interrupted"]) {
  test(`useSound resumes a context that is ${state} before it starts the tone`, async (t) => {
    const useSound = await loadUseSound(t);
    const startedIn = [];
    const { played, contexts, getResumeCalls } = installFakeAudioContext(t, {
      state,
      resumeImpl: async (ctx) => {
        await null;
        startedIn.push(...played);
        ctx.state = "running";
      },
    });
    const hook = mountSound(t, useSound);

    act(() => hook.sound.playClick());
    // resume() has to be called in the click itself, or the browser refuses it.
    assert.equal(getResumeCalls(), 1);
    await settle();
    assert.deepEqual(startedIn, []);
    assert.deepEqual(played, [800]);

    contexts[0].state = state;
    act(() => hook.sound.playClick());
    await settle();
    assert.deepEqual(played, [800, 800]);
  });
}

test("useSound uses one context for quick taps while it resumes", async (t) => {
  const useSound = await loadUseSound(t);
  const { played, getCreated } = installFakeAudioContext(t, { state: "suspended" });
  const hook = mountSound(t, useSound);

  act(() => {
    hook.sound.playTone(100, 0.1);
    hook.sound.playTone(200, 0.1);
    hook.sound.playTone(300, 0.1);
  });
  await settle();

  assert.deepEqual(played, [100, 200, 300]);
  assert.equal(getCreated(), 1);
});

test("useSound survives a resume that fails and tries again with the next tone", async (t) => {
  const useSound = await loadUseSound(t);
  const unhandled = [];
  const onUnhandled = (reason) => unhandled.push(reason);
  process.on("unhandledRejection", onUnhandled);
  t.after(() => process.off("unhandledRejection", onUnhandled));
  const outcomes = [
    () => Promise.reject(new Error("not allowed")),
    () => {
      throw new Error("not allowed");
    },
    // Settled, but still not running.
    () => Promise.resolve(),
    async (ctx) => {
      ctx.state = "running";
    },
  ];
  const { played, getCreated } = installFakeAudioContext(t, {
    state: "suspended",
    resumeImpl: (ctx) => outcomes.shift()(ctx),
  });
  const hook = mountSound(t, useSound);

  for (let i = 1; i <= 3; i += 1) {
    act(() => hook.sound.playTone(i, 0.1));
    await settle();
    assert.deepEqual(played, []);
  }
  act(() => hook.sound.playTone(4, 0.1));
  await settle();

  assert.deepEqual(played, [4]);
  assert.equal(getCreated(), 1);
  assert.deepEqual(unhandled, []);
});

test("useSound follows the sound setting while the context resumes", async (t) => {
  const useSound = await loadUseSound(t);
  const waiting = [];
  const { played } = installFakeAudioContext(t, {
    state: "suspended",
    resumeImpl: (ctx) =>
      new Promise((resolve) => {
        waiting.push(() => {
          ctx.state = "running";
          resolve();
        });
      }),
  });
  const muted = mountSound(t, useSound);
  act(() => muted.sound.playClick());
  muted.setEnabled(false);
  const closed = mountSound(t, useSound);
  act(() => closed.sound.playClick());
  closed.unmount();

  assert.equal(waiting.length, 2);
  waiting.forEach((resume) => resume());
  await settle();

  assert.deepEqual(played, []);
});

test("useSound drops a tone that waited too long for the context", async (t) => {
  const useSound = await loadUseSound(t);
  let resume;
  const { played, contexts } = installFakeAudioContext(t, {
    state: "suspended",
    resumeImpl: (ctx) =>
      new Promise((resolve) => {
        resume = () => {
          ctx.state = "running";
          resolve();
        };
      }),
  });
  t.mock.timers.enable({ apis: ["Date"] });
  const hook = mountSound(t, useSound);

  act(() => hook.sound.playTone(100, 0.1));
  t.mock.timers.tick(1001);
  resume();
  await settle();
  assert.deepEqual(played, []);

  contexts[0].state = "suspended";
  act(() => hook.sound.playTone(200, 0.1));
  t.mock.timers.tick(1000);
  resume();
  await settle();
  assert.deepEqual(played, [200]);
});

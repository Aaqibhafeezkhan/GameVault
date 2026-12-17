import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { act, create } from "react-test-renderer";
import { useTimer } from "../src/hooks/useTimer.js";

function mockIntervals(t) {
  let now = 0;
  let nextHandle = 0;
  const intervals = new Map();
  const cleared = [];

  t.mock.method(globalThis, "setInterval", (callback, delay) => {
    const handle = ++nextHandle;
    intervals.set(handle, { callback, delay });
    return handle;
  });
  t.mock.method(globalThis, "clearInterval", (handle) => {
    cleared.push(handle);
    intervals.delete(handle);
  });
  t.mock.method(Date, "now", () => now);

  return {
    intervals,
    cleared,
    setNow(value) {
      now = value;
    },
  };
}

function mountTimer(t, countDown = false, initialSeconds = 0) {
  let timer;
  function TimerHarness() {
    timer = useTimer(countDown, initialSeconds);
    return createElement("output", null, String(timer.elapsed));
  }

  let tree;
  let mounted = false;
  act(() => {
    tree = create(createElement(TimerHarness));
    mounted = true;
  });

  const unmount = () => {
    if (!mounted) return;
    act(() => tree.unmount());
    mounted = false;
  };
  t.after(unmount);

  return {
    get timer() {
      return timer;
    },
    unmount,
    elapsed() {
      return Number(tree.root.findByType("output").children[0]);
    },
  };
}

test("useTimer clears the active interval when its component unmounts", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t);

  act(() => hook.timer.start());

  assert.equal(clock.intervals.size, 1);
  const [handle] = clock.intervals.keys();

  hook.unmount();

  assert.deepEqual(clock.cleared, [handle]);
  assert.equal(clock.intervals.size, 0);
});

test("useTimer cleanup remains safe after an explicit stop", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t);

  act(() => hook.timer.start());
  const [handle] = clock.intervals.keys();
  act(() => hook.timer.stop());

  assert.equal(clock.intervals.size, 0);
  hook.unmount();

  assert.deepEqual(clock.cleared, [handle, null]);
});

test("useTimer cleanup is safe when the timer was never started", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t);

  hook.unmount();

  assert.deepEqual(clock.cleared, [null]);
  assert.equal(clock.intervals.size, 0);
});

test("repeated start calls do not create duplicate intervals", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t);

  act(() => {
    hook.timer.start();
    hook.timer.start();
  });

  assert.equal(clock.intervals.size, 1);
  const [handle] = clock.intervals.keys();
  hook.unmount();

  assert.deepEqual(clock.cleared, [handle]);
});

test("count-up and countdown values are preserved across stop and restart", (t) => {
  const clock = mockIntervals(t);

  for (const [countDown, initialSeconds, firstValue, secondValue] of [
    [false, 5, 6, 7],
    [true, 3, 2, 1],
  ]) {
    clock.setNow(0);
    const hook = mountTimer(t, countDown, initialSeconds);

    act(() => hook.timer.start());
    const firstInterval = clock.intervals.get([...clock.intervals.keys()].at(-1));
    clock.setNow(1000);
    act(() => firstInterval.callback());
    assert.equal(hook.elapsed(), firstValue);

    act(() => hook.timer.stop());
    clock.setNow(1000);
    act(() => hook.timer.start());
    const secondInterval = clock.intervals.get([...clock.intervals.keys()].at(-1));
    clock.setNow(2000);
    act(() => secondInterval.callback());
    assert.equal(hook.elapsed(), secondValue);

    hook.unmount();
  }
});

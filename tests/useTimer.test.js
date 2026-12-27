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
  t.mock.method(performance, "now", () => now);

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

test("a countdown clears its interval on the first tick that reaches zero", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t, true, 1);

  act(() => hook.timer.start());
  const [[handle, interval]] = clock.intervals;

  clock.setNow(800);
  act(() => interval.callback());
  assert.equal(hook.elapsed(), 1);
  assert.deepEqual(clock.cleared, []);

  clock.setNow(1000);
  act(() => interval.callback());
  assert.equal(hook.elapsed(), 0);
  assert.deepEqual(clock.cleared, [handle]);
  assert.equal(clock.intervals.size, 0);
});

test("a countdown that starts at zero schedules no interval", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t, true, 0);

  act(() => hook.timer.start());

  assert.equal(clock.intervals.size, 0);
  assert.equal(hook.elapsed(), 0);
});

test("a finished countdown runs again after reset and start", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t, true, 1);

  act(() => hook.timer.start());
  const [first] = clock.intervals.values();
  clock.setNow(1000);
  act(() => first.callback());

  act(() => hook.timer.start());
  assert.equal(clock.intervals.size, 0);

  act(() => {
    hook.timer.reset(3);
    hook.timer.start();
  });
  assert.equal(clock.intervals.size, 1);
  assert.equal(hook.elapsed(), 3);

  const [second] = clock.intervals.values();
  clock.setNow(2000);
  act(() => second.callback());
  assert.equal(hook.elapsed(), 2);
  assert.equal(clock.intervals.size, 1);
});

test("count-up from zero keeps running", (t) => {
  const clock = mockIntervals(t);
  const hook = mountTimer(t);

  act(() => hook.timer.start());
  const [interval] = clock.intervals.values();
  act(() => interval.callback());

  assert.equal(hook.elapsed(), 0);
  assert.equal(clock.intervals.size, 1);
});

import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { useTimer } from '../src/hooks/useTimer.js';

function timerHarness(t, ...options) {
  let now = 10_000;
  let wallClock = 10_000;
  let nextId = 1;
  const intervals = new Map();
  t.mock.method(Date, 'now', () => wallClock);
  t.mock.method(performance, 'now', () => now);
  t.mock.method(globalThis, 'setInterval', (callback) => {
    const id = nextId++;
    intervals.set(id, callback);
    return id;
  });
  t.mock.method(globalThis, 'clearInterval', (id) => intervals.delete(id));

  let timer;
  function Probe() {
    timer = useTimer(...options);
    return null;
  }
  let view;
  act(() => { view = create(createElement(Probe)); });
  t.after(() => {
    act(() => timer.stop());
    act(() => view.unmount());
  });

  return {
    get seconds() { return timer.elapsed; },
    get runningIntervals() { return intervals.size; },
    start() { act(() => timer.start()); },
    stop() { act(() => timer.stop()); },
    reset(value) { act(() => timer.reset(value)); },
    advance(ms) {
      now += ms;
      wallClock += ms;
      act(() => { for (const callback of intervals.values()) callback(); });
    },
    // Move only the wall clock, as an OS clock adjustment would, then tick.
    jumpWallClock(ms) {
      wallClock += ms;
      act(() => { for (const callback of intervals.values()) callback(); });
    },
  };
}

for (const remaining of [9, 5, 1]) {
  test(`a countdown resumes from ${remaining} remaining seconds`, (t) => {
    const timer = timerHarness(t, true, 10);
    timer.start();
    timer.advance((10 - remaining) * 1000);
    assert.equal(timer.seconds, remaining);
    timer.stop();
    timer.advance(30_000);
    assert.equal(timer.seconds, remaining);

    timer.start();
    timer.advance(200);
    assert.equal(timer.seconds, remaining);
    timer.advance(800);
    assert.equal(timer.seconds, remaining - 1);
  });
}

test('a count-up resumes from its elapsed value', (t) => {
  const timer = timerHarness(t);
  timer.start();
  timer.advance(4_000);
  timer.stop();
  timer.advance(30_000);
  assert.equal(timer.seconds, 4);

  timer.start();
  timer.advance(1_000);
  assert.equal(timer.seconds, 5);
});

for (const countDown of [true, false]) {
  test(`reset restores the initial value in ${countDown ? 'countdown' : 'count-up'} mode`, (t) => {
    const timer = timerHarness(t, countDown, 10);
    timer.start();
    timer.advance(2_000);
    timer.stop();
    timer.reset(6);
    assert.equal(timer.seconds, 6);
    timer.start();
    timer.advance(1_000);
    assert.equal(timer.seconds, countDown ? 5 : 7);

    timer.stop();
    timer.reset();
    assert.equal(timer.seconds, 10);
    assert.equal(timer.runningIntervals, 0);
    timer.start();
    timer.advance(1_000);
    assert.equal(timer.seconds, countDown ? 9 : 11);
  });
}

test('starting an active timer does not restart it or duplicate its interval', (t) => {
  const timer = timerHarness(t, true, 10);
  timer.start();
  timer.advance(1_500);
  assert.equal(timer.seconds, 9);

  timer.start();
  assert.equal(timer.runningIntervals, 1);
  timer.advance(500);
  assert.equal(timer.seconds, 8);
});

test('a count-up ignores wall-clock jumps in both directions', (t) => {
  const timer = timerHarness(t);
  timer.start();
  timer.advance(3_000);
  assert.equal(timer.seconds, 3);

  // Wall clock jumps backward an hour: elapsed must not move backward.
  timer.jumpWallClock(-3_600_000);
  assert.equal(timer.seconds, 3);

  // Wall clock jumps forward an hour: elapsed must not leap forward.
  timer.jumpWallClock(7_200_000);
  assert.equal(timer.seconds, 3);

  // Real elapsed runtime still advances the timer normally.
  timer.advance(2_000);
  assert.equal(timer.seconds, 5);
});

test('a countdown ignores wall-clock jumps in both directions', (t) => {
  const timer = timerHarness(t, true, 10);
  timer.start();
  timer.advance(3_000);
  assert.equal(timer.seconds, 7);

  // A forward wall-clock jump must not finish the countdown early.
  timer.jumpWallClock(3_600_000);
  assert.equal(timer.seconds, 7);
  assert.equal(timer.runningIntervals, 1);

  // A backward wall-clock jump must not give time back.
  timer.jumpWallClock(-7_200_000);
  assert.equal(timer.seconds, 7);

  timer.advance(7_000);
  assert.equal(timer.seconds, 0);
  assert.equal(timer.runningIntervals, 0);
});

test('stop/resume and reset keep elapsed value across wall-clock jumps', (t) => {
  const timer = timerHarness(t, true, 10);
  timer.start();
  timer.advance(4_000);
  assert.equal(timer.seconds, 6);

  timer.stop();
  timer.jumpWallClock(3_600_000);
  timer.advance(30_000);
  assert.equal(timer.seconds, 6);

  timer.start();
  timer.jumpWallClock(-3_600_000);
  assert.equal(timer.seconds, 6);
  timer.advance(1_000);
  assert.equal(timer.seconds, 5);

  timer.stop();
  timer.reset(8);
  assert.equal(timer.seconds, 8);
  timer.start();
  timer.jumpWallClock(3_600_000);
  assert.equal(timer.seconds, 8);
  timer.advance(2_000);
  assert.equal(timer.seconds, 6);
});

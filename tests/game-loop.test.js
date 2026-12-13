import test from 'node:test';
import assert from 'node:assert/strict';
import { startGameLoop } from '../src/hooks/useGameLoop.js';

function browserFrames(initiallyHidden = false) {
  const document = new EventTarget();
  document.hidden = initiallyHidden;
  const pending = new Map();
  let nextId = 0;
  return {
    document,
    requestAnimationFrame(callback) {
      const id = nextId++;
      pending.set(id, callback);
      return id;
    },
    cancelAnimationFrame(id) { pending.delete(id); },
    tick(timestamp) {
      const ready = [...pending.keys()];
      for (const id of ready) {
        const callback = pending.get(id);
        pending.delete(id);
        callback?.(timestamp);
      }
    },
    visibility(hidden) {
      document.hidden = hidden;
      document.dispatchEvent(new Event('visibilitychange'));
    },
    get pending() { return pending.size; },
  };
}

test('foreground timing remains unchanged and a long frame has bounded delta', () => {
  const browser = browserFrames();
  const timestamps = [];
  const dispose = startGameLoop((timestamp) => timestamps.push(timestamp), browser);

  for (const time of [100, 116, 133, 7133, 7149]) browser.tick(time);

  assert.deepEqual(timestamps, [100, 116, 133, 183, 199]);
  dispose();
});

test('hidden time is not accumulated and repeated visibility events leave one frame', () => {
  const browser = browserFrames();
  const timestamps = [];
  const dispose = startGameLoop((timestamp) => timestamps.push(timestamp), browser);
  browser.tick(100);
  browser.tick(116);

  browser.visibility(true);
  assert.equal(browser.pending, 0);
  browser.tick(5000);
  browser.visibility(false);
  browser.visibility(false);
  assert.equal(browser.pending, 1);
  browser.tick(5200);
  browser.tick(5216);
  assert.deepEqual(timestamps, [100, 116, 116, 132]);
  dispose();
});

test('starting hidden waits for visibility; cleanup prevents subsequent frames', () => {
  const browser = browserFrames(true);
  const timestamps = [];
  const dispose = startGameLoop((timestamp) => timestamps.push(timestamp), browser);
  assert.equal(browser.pending, 0);
  browser.tick(100);
  browser.visibility(false);
  assert.equal(browser.pending, 1);
  browser.tick(1000);
  assert.deepEqual(timestamps, [1000]);
  dispose();
  browser.visibility(true);
  browser.visibility(false);
  browser.tick(1016);
  assert.equal(browser.pending, 0);
  assert.deepEqual(timestamps, [1000]);
});

test('a synchronous unmount inside a callback does not restart the loop', () => {
  const browser = browserFrames();
  const dispose = startGameLoop(() => dispose(), browser);
  browser.tick(100);
  assert.equal(browser.pending, 0);
});

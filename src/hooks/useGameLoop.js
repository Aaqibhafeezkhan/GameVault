import { useEffect, useRef } from "react";

const MAX_FRAME_DELTA_MS = 50;

// Keep rAF's initial time origin but advance gameplay only while visible.
export function startGameLoop(callback, browser = window) {
  const { document } = browser;
  let frame = null;
  let previousFrame = null;
  let gameTime = null;
  let stopped = false;

  function schedule() {
    if (!stopped && !document.hidden && frame === null) {
      frame = browser.requestAnimationFrame(loop);
    }
  }

  function loop(timestamp) {
    frame = null;
    if (stopped || document.hidden) return;
    if (gameTime === null) {
      gameTime = timestamp;
    } else if (previousFrame !== null) {
      gameTime += Math.min(timestamp - previousFrame, MAX_FRAME_DELTA_MS);
    }
    previousFrame = timestamp;
    callback(gameTime);
    schedule();
  }

  function cancelFrame() {
    if (frame === null) return;
    browser.cancelAnimationFrame(frame);
    frame = null;
  }

  function syncVisibility() {
    if (document.hidden) {
      previousFrame = null;
      cancelFrame();
    } else {
      schedule();
    }
  }

  document.addEventListener("visibilitychange", syncVisibility);
  schedule();
  return () => {
    stopped = true;
    document.removeEventListener("visibilitychange", syncVisibility);
    cancelFrame();
  };
}

export function useGameLoop(callback, active) {
  const callbackRef = useRef(callback);
  callbackRef.current = callback;

  useEffect(() => {
    if (!active) return;
    return startGameLoop((timestamp) => callbackRef.current(timestamp));
  }, [active]);
}

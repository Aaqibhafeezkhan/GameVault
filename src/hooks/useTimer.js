import { useEffect, useState, useRef, useCallback } from "react";

// Elapsed time must come from a monotonic clock: performance.now() only moves
// forward with real runtime, so operating-system or user wall-clock changes
// cannot make a timer jump backward or finish early/late. Date.now() is only
// a deterministic fallback for environments without performance.now().
function monotonicNow() {
  return typeof performance !== "undefined" &&
    typeof performance.now === "function"
    ? performance.now()
    : Date.now();
}

function documentIsHidden() {
  return typeof document !== "undefined" && Boolean(document.hidden);
}

export function useTimer(countDown = false, initialSeconds = 0) {
  const [elapsed, setElapsed] = useState(initialSeconds);
  const intervalRef = useRef(null);
  // Exact seconds, including any fraction preserved across a pause, so a
  // timer suspended mid-second resumes from where it actually stopped.
  const elapsedRef = useRef(initialSeconds);
  const startedAtRef = useRef(null);
  const startingSecondsRef = useRef(initialSeconds);
  // True only while a running timer is suspended because the document is
  // hidden. A timer stopped by hand is never resumed by a visibility change.
  const suspendedRef = useRef(false);

  const displaySeconds = useCallback(
    (exactSeconds) =>
      countDown ? Math.ceil(exactSeconds) : Math.floor(exactSeconds),
    [countDown],
  );

  const exactSecondsNow = useCallback(() => {
    if (intervalRef.current === null || startedAtRef.current === null) {
      return elapsedRef.current;
    }
    const secondsSinceStart = (monotonicNow() - startedAtRef.current) / 1000;
    return countDown
      ? Math.max(0, startingSecondsRef.current - secondsSinceStart)
      : startingSecondsRef.current + secondsSinceStart;
  }, [countDown]);

  const runInterval = useCallback(() => {
    startedAtRef.current = monotonicNow();
    startingSecondsRef.current = elapsedRef.current;
    intervalRef.current = setInterval(() => {
      const exactSeconds = exactSecondsNow();
      elapsedRef.current = exactSeconds;
      setElapsed(displaySeconds(exactSeconds));
      if (countDown && exactSeconds === 0) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
        startedAtRef.current = null;
      }
    }, 200);
  }, [countDown, displaySeconds, exactSecondsNow]);

  const start = useCallback(() => {
    if (intervalRef.current || suspendedRef.current) return;
    // A finished countdown has nothing left to count until reset() gives it time again.
    if (countDown && elapsedRef.current <= 0) return;
    // Starting in a hidden tab must not burn time nobody can see: stay
    // suspended and let the visibility listener resume on return.
    if (documentIsHidden()) {
      suspendedRef.current = true;
      return;
    }
    runInterval();
  }, [countDown, runInterval]);

  const stop = useCallback(() => {
    elapsedRef.current = exactSecondsNow();
    setElapsed(displaySeconds(elapsedRef.current));
    clearInterval(intervalRef.current);
    intervalRef.current = null;
    startedAtRef.current = null;
    suspendedRef.current = false;
  }, [displaySeconds, exactSecondsNow]);

  const reset = useCallback(
    (newInitial) => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      startedAtRef.current = null;
      suspendedRef.current = false;
      const val = newInitial !== undefined ? newInitial : initialSeconds;
      elapsedRef.current = val;
      setElapsed(val);
    },
    [initialSeconds],
  );

  // GameShell auto-pauses gameplay when the document becomes hidden, but a
  // timer deriving elapsed time from a monotonic clock would keep counting
  // through the hidden period. Suspend a running timer on hide and resume
  // it on show, so hidden time never counts against the player.
  useEffect(() => {
    if (typeof document === "undefined" ||
        typeof document.addEventListener !== "function") {
      return undefined;
    }
    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (intervalRef.current !== null) {
          elapsedRef.current = exactSecondsNow();
          setElapsed(displaySeconds(elapsedRef.current));
          clearInterval(intervalRef.current);
          intervalRef.current = null;
          startedAtRef.current = null;
          suspendedRef.current = true;
        }
        return;
      }
      if (suspendedRef.current) {
        suspendedRef.current = false;
        if (!countDown || elapsedRef.current > 0) runInterval();
      }
    };
    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [countDown, displaySeconds, exactSecondsNow, runInterval]);

  // Stop a running timer when the component using this hook unmounts.
  // Safe when the timer was never started or was already stopped:
  // clearInterval(null) is a no-op and intervalRef is already null.
  useEffect(() => {
    return () => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      suspendedRef.current = false;
    };
  }, []);

  return { elapsed, start, stop, reset };
}

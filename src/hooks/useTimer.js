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

export function useTimer(countDown = false, initialSeconds = 0) {
  const [elapsed, setElapsed] = useState(initialSeconds);
  const intervalRef = useRef(null);
  const elapsedRef = useRef(initialSeconds);

  const start = useCallback(() => {
    if (intervalRef.current) return;
    // A finished countdown has nothing left to count until reset() gives it time again.
    if (countDown && elapsedRef.current <= 0) return;
    const startedAt = monotonicNow();
    const startingSeconds = elapsedRef.current;
    intervalRef.current = setInterval(() => {
      const secondsSinceStart = Math.floor((monotonicNow() - startedAt) / 1000);
      const newElapsed = countDown
        ? Math.max(0, startingSeconds - secondsSinceStart)
        : startingSeconds + secondsSinceStart;
      elapsedRef.current = newElapsed;
      setElapsed(newElapsed);
      if (countDown && newElapsed === 0) {
        clearInterval(intervalRef.current);
        intervalRef.current = null;
      }
    }, 200);
  }, [countDown]);

  const stop = useCallback(() => {
    clearInterval(intervalRef.current);
    intervalRef.current = null;
  }, []);

  const reset = useCallback(
    (newInitial) => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
      const val = newInitial !== undefined ? newInitial : initialSeconds;
      elapsedRef.current = val;
      setElapsed(val);
    },
    [initialSeconds],
  );

  // Stop a running timer when the component using this hook unmounts.
  // Safe when the timer was never started or was already stopped:
  // clearInterval(null) is a no-op and intervalRef is already null.
  useEffect(() => {
    return () => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, []);

  return { elapsed, start, stop, reset };
}

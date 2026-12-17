import { useEffect, useState, useRef, useCallback } from "react";

export function useTimer(countDown = false, initialSeconds = 0) {
  const [elapsed, setElapsed] = useState(initialSeconds);
  const intervalRef = useRef(null);
  const elapsedRef = useRef(initialSeconds);

  const start = useCallback(() => {
    if (intervalRef.current) return;
    const startedAt = Date.now();
    const startingSeconds = elapsedRef.current;
    intervalRef.current = setInterval(() => {
      const secondsSinceStart = Math.floor((Date.now() - startedAt) / 1000);
      const newElapsed = countDown
        ? Math.max(0, startingSeconds - secondsSinceStart)
        : startingSeconds + secondsSinceStart;
      elapsedRef.current = newElapsed;
      setElapsed(newElapsed);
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

  useEffect(() => {
    return () => {
      clearInterval(intervalRef.current);
      intervalRef.current = null;
    };
  }, []);

  return { elapsed, start, stop, reset };
}

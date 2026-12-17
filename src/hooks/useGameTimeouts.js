import { useCallback, useEffect, useRef } from "react";

export function useGameTimeouts() {
  const pending = useRef(new Set());

  const cancelTimeout = useCallback((handle) => {
    if (pending.current.delete(handle)) clearTimeout(handle);
  }, []);

  const cancelAllTimeouts = useCallback(() => {
    for (const handle of pending.current) clearTimeout(handle);
    pending.current.clear();
  }, []);

  useEffect(() => cancelAllTimeouts, [cancelAllTimeouts]);

  const scheduleTimeout = useCallback((callback, delay) => {
    const handle = setTimeout(() => {
      if (pending.current.delete(handle)) callback();
    }, delay);
    pending.current.add(handle);
    return handle;
  }, []);

  return { scheduleTimeout, cancelTimeout, cancelAllTimeouts };
}

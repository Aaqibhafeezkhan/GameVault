import { useState, useCallback, useEffect, useLayoutEffect, useRef } from "react";

// The browser sends "storage" events to other tabs only, so hooks on this page
// tell each other about changes through this set.
const subscribers = new Set();

export function parseStoredValue(rawValue, initial) {
  if (rawValue === null || rawValue === undefined) {
    return initial;
  }
  try {
    return JSON.parse(rawValue);
  } catch {
    return initial;
  }
}

export function readStoredValue(key, initial, storage) {
  try {
    const store = storage || window.localStorage;
    return parseStoredValue(store.getItem(key), initial);
  } catch {
    return initial;
  }
}

export function writeStoredValue(key, value, storage) {
  try {
    const store = storage || window.localStorage;
    store.setItem(key, JSON.stringify(value));
    return true;
  } catch {
    return false;
  }
}

// Makes the hooks on this page read a key again after it was written or removed.
// Without a key all of them do, as after localStorage.clear().
export function notifyStoredValueChange(key = null, source = null) {
  for (const subscriber of [...subscribers]) {
    if (subscriber !== source) subscriber(key);
  }
}

export function useLocalStorage(key, initial) {
  const [storedValue, setStoredValue] = useState(() => readStoredValue(key, initial));
  const [writeFailed, setWriteFailed] = useState(false);
  const latestRef = useRef(storedValue);
  const subscriberRef = useRef(null);
  const initialRef = useRef(initial);
  initialRef.current = initial;

  const update = useCallback((next, clearWriteFailure = true) => {
    latestRef.current = next;
    setStoredValue(() => next);
    if (clearWriteFailure) setWriteFailed(false);
  }, []);

  // A layout effect, so that writes from another component's effect are not missed.
  useLayoutEffect(() => {
    const subscriber = (changedKey) => {
      if (changedKey === null || changedKey === key) {
        update(readStoredValue(key, initialRef.current));
      }
    };
    subscriberRef.current = subscriber;
    subscribers.add(subscriber);
    return () => {
      subscribers.delete(subscriber);
    };
  }, [key, update]);

  useEffect(() => {
    if (typeof window === "undefined" || typeof window.addEventListener !== "function") {
      return undefined;
    }

    const handleStorage = (event) => {
      if (!event || (event.key !== null && event.key !== key)) {
        return;
      }
      try {
        if (event.storageArea != null && event.storageArea !== window.localStorage) {
          return;
        }
      } catch {
        // Access to localStorage itself can be blocked.
        return;
      }

      const fallback = initialRef.current;
      if (event.key === null) {
        update(fallback);
        return;
      }
      update(parseStoredValue(event.newValue, fallback));
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [key, update]);

  const setValue = useCallback(
    (value) => {
      const next = typeof value === "function" ? value(latestRef.current) : value;
      update(next, false);
      const saved = writeStoredValue(key, next);
      setWriteFailed(!saved);
      if (saved) notifyStoredValueChange(key, subscriberRef.current);
    },
    [key, update]
  );

  return [storedValue, setValue, writeFailed];
}

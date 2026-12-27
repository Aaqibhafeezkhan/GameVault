import { useState, useCallback, useEffect, useRef } from "react";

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

// The third result is true while the current value comes from a failed write.
export function useLocalStorage(key, initial) {
  const [storedValue, setStoredValue] = useState(() => readStoredValue(key, initial));
  const [writeFailed, setWriteFailed] = useState(false);
  // Keep batched updates in order without writing inside a React state updater.
  const valueRef = useRef(storedValue);
  const initialRef = useRef(initial);
  initialRef.current = initial;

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
      const next = event.key === null ? fallback : parseStoredValue(event.newValue, fallback);
      valueRef.current = next;
      setStoredValue(next);
      setWriteFailed(false);
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [key]);

  const setValue = useCallback(
    (value) => {
      const next = typeof value === "function" ? value(valueRef.current) : value;
      valueRef.current = next;
      setStoredValue(next);
      setWriteFailed(!writeStoredValue(key, next));
    },
    [key]
  );

  return [storedValue, setValue, writeFailed];
}

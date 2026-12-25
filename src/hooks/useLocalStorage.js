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

export function useLocalStorage(key, initial) {
  const [storedValue, setStoredValue] = useState(() => readStoredValue(key, initial));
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
      if (
        event.storageArea != null &&
        typeof window.localStorage !== "undefined" &&
        event.storageArea !== window.localStorage
      ) {
        return;
      }

      const fallback = initialRef.current;
      if (event.key === null) {
        setStoredValue(fallback);
        return;
      }
      setStoredValue(parseStoredValue(event.newValue, fallback));
    };

    window.addEventListener("storage", handleStorage);
    return () => {
      window.removeEventListener("storage", handleStorage);
    };
  }, [key]);

  const setValue = useCallback(
    (value) => {
      setStoredValue((previous) => {
        const next = typeof value === "function" ? value(previous) : value;
        writeStoredValue(key, next);
        return next;
      });
    },
    [key]
  );

  return [storedValue, setValue];
}

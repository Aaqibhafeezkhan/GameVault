const STORAGE_KEY = "gv_vite_preload_recovery_attempt";
const RETRY_WINDOW_MS = 30_000;

/**
 * Recover from stale Vite chunks when a tab survives a deployment.
 *
 * Vite dispatches this event when a dynamically imported chunk cannot be loaded.
 * Reloading fetches the current HTML entrypoint and its matching hashed assets.
 * The session timestamp limits recovery to one reload per window, preventing a
 * persistent asset outage from creating an infinite reload loop.
 */
export function installVitePreloadRecovery(windowObject, now = Date.now) {
  if (
    !windowObject?.addEventListener ||
    typeof windowObject.location?.reload !== "function"
  ) {
    return () => {};
  }

  let storage;
  try {
    storage = windowObject.sessionStorage;
  } catch {
    return () => {};
  }

  if (
    typeof storage?.getItem !== "function" ||
    typeof storage?.setItem !== "function"
  ) {
    return () => {};
  }

  const handlePreloadError = (event) => {
    let lastAttempt;
    try {
      lastAttempt = Number(storage.getItem(STORAGE_KEY));
    } catch {
      return;
    }

    const timestamp = now();
    const retryIsLimited =
      Number.isFinite(lastAttempt) &&
      lastAttempt > 0 &&
      timestamp >= lastAttempt &&
      timestamp - lastAttempt < RETRY_WINDOW_MS;

    if (retryIsLimited) return;

    try {
      storage.setItem(STORAGE_KEY, String(timestamp));
    } catch {
      return;
    }

    event.preventDefault();
    windowObject.location.reload();
  };

  windowObject.addEventListener("vite:preloadError", handlePreloadError);
  return () =>
    windowObject.removeEventListener("vite:preloadError", handlePreloadError);
}

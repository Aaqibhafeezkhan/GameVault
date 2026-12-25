const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(browser = globalThis.window) {
  return Boolean(browser?.matchMedia?.(REDUCED_MOTION_QUERY)?.matches);
}

export function getScrollBehavior(browser = globalThis.window) {
  return prefersReducedMotion(browser) ? "auto" : "smooth";
}

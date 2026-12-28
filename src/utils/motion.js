const REDUCED_MOTION_QUERY = "(prefers-reduced-motion: reduce)";

export function prefersReducedMotion(browser = globalThis.window) {
  return Boolean(browser?.matchMedia?.(REDUCED_MOTION_QUERY)?.matches);
}

export function getScrollBehavior(browser = globalThis.window) {
  return prefersReducedMotion(browser) ? "auto" : "smooth";
}

// For decorative canvas motion, such as a scrolling background: the frame count
// (or offset) to draw it with. Always 0 with reduced motion, so it stands still.
export function getDecorativeFrame(frame, browser = globalThis.window) {
  return prefersReducedMotion(browser) ? 0 : frame;
}

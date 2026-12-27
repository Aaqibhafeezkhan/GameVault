export const DEFAULT_VOLUME = 100;

// Stored settings can be edited or damaged, so anything that is not a number means the default.
export function normalizeVolume(value) {
  if (!Number.isFinite(value)) return DEFAULT_VOLUME;
  return Math.min(100, Math.max(0, Math.round(value)));
}

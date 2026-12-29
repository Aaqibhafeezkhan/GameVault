// The unprefixed name first; older Safari versions only have the prefixed one.
export function getAudioContextClass() {
  if (typeof window === "undefined") return undefined;
  return window.AudioContext || window.webkitAudioContext;
}

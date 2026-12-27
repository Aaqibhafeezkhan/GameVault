// Reads a controller with the "standard" layout of the Gamepad API and turns it into Tetris keys.
export const STICK_DEAD_ZONE = 0.5;
export const REPEAT_DELAY_MS = 200;
export const REPEAT_INTERVAL_MS = 60;

const BUTTON_KEYS = [
  [0, "ArrowUp"], // A or Cross: rotate
  [2, " "], // X or Square: hard drop
  [3, "h"], // Y or Triangle: hold
];
const MOVES = [
  { key: "ArrowLeft", button: 14, axis: 0, sign: -1 },
  { key: "ArrowRight", button: 15, axis: 0, sign: 1 },
  { key: "ArrowDown", button: 13, axis: 1, sign: 1 },
];

function readGamepads() {
  try {
    return globalThis.navigator?.getGamepads?.() ?? [];
  } catch {
    return []; // A permissions policy can block the API.
  }
}

function heldKeys(pad) {
  const pressed = (index) => pad.buttons[index]?.pressed === true;
  const x = pad.axes[0] ?? 0;
  const y = pad.axes[1] ?? 0;
  // Only the stronger direction of the stick counts, so a slanted push does not also drop the piece.
  const stickAxis = Math.abs(x) >= Math.abs(y) ? 0 : 1;
  const tilted = ({ axis, sign }) => axis === stickAxis && (axis === 0 ? x : y) * sign > STICK_DEAD_ZONE;
  return [
    ...BUTTON_KEYS.filter(([index]) => pressed(index)).map(([, key]) => key),
    ...MOVES.filter((move) => pressed(move.button) || tilted(move)).map((move) => move.key),
  ];
}

// Returns a function that gives the keys to handle at `timestamp`. Movement repeats while it is
// held; the other buttons act once. Without `active`, nothing acts, and what is held then has to be
// released first, so that the button that closes a dialog does not also move the piece.
export function createGamepadReader(getGamepads = readGamepads) {
  let padIndex = null;
  let held = new Map(); // key -> time of its next repeat

  return (timestamp, active = true) => {
    const pads = Array.from(getGamepads()).filter((pad) => pad?.connected && pad.mapping === "standard");
    const pad = pads.find((candidate) => candidate.index === padIndex) ?? pads[0];
    if (!pad) {
      padIndex = null;
      held = new Map();
      return [];
    }
    if (pad.index !== padIndex) {
      padIndex = pad.index;
      held = new Map();
    }

    const next = new Map();
    const keys = [];
    for (const key of heldKeys(pad)) {
      const repeats = MOVES.some((move) => move.key === key);
      const due = held.get(key);
      if (!active) {
        next.set(key, Infinity);
      } else if (due === undefined) {
        keys.push(key);
        next.set(key, repeats ? timestamp + REPEAT_DELAY_MS : Infinity);
      } else if (timestamp >= due) {
        keys.push(key);
        next.set(key, timestamp + REPEAT_INTERVAL_MS);
      } else {
        next.set(key, due);
      }
    }
    held = next;
    return keys;
  };
}

// Pure keyboard-targeting helpers for Shape Shooter, kept separate from the
// canvas component so selection and hit rules can be unit-tested directly.

const DIRECTIONS = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

export function isArrowKey(key) {
  return Object.hasOwn(DIRECTIONS, key);
}

/**
 * Pick the shape the keyboard selection should move to.
 *
 * With no current selection (or a selection that has expired) the oldest
 * shape is chosen, since it is closest to shrinking away. Otherwise the
 * nearest shape in the pressed direction wins, favouring shapes aligned
 * with the current one; at the edge of the board the selection wraps to
 * the shape furthest in the opposite direction. Returns null when there
 * are no shapes to select.
 */
export function moveSelection(shapes, selectedId, key) {
  if (shapes.length === 0) return null;
  const direction = DIRECTIONS[key];
  if (!direction) return null;

  const current = shapes.find((shape) => shape.id === selectedId);
  if (!current) return shapes[0];

  const others = shapes.filter((shape) => shape.id !== current.id);
  if (others.length === 0) return current;

  const ranked = others
    .map((shape) => {
      const dx = shape.x - current.x;
      const dy = shape.y - current.y;
      return {
        shape,
        // Distance along the pressed direction, and drift across it.
        primary: dx * direction.x + dy * direction.y,
        perpendicular: Math.abs(dx * direction.y - dy * direction.x),
      };
    })
    .sort((a, b) => a.primary - b.primary || a.perpendicular - b.perpendicular);

  const ahead = ranked.filter((entry) => entry.primary > 0);
  if (ahead.length === 0) return ranked[0].shape; // wrap around the edge
  ahead.sort(
    (a, b) =>
      a.primary + a.perpendicular * 2 - (b.primary + b.perpendicular * 2),
  );
  return ahead[0].shape;
}

/**
 * Resolve an Enter/Space activation against the current selection.
 *
 * A hit only counts while the selected shape is still visible (younger
 * than the shrink time), matching what a pointer player can click.
 * Activating with no selection, or after the selected shape has shrunk
 * away, is a miss and leaves the shapes untouched.
 */
export function attemptKeyboardHit(shapes, selectedId, now, shrinkTime) {
  const shape = shapes.find((candidate) => candidate.id === selectedId);
  if (!shape || now - shape.born >= shrinkTime) {
    return { hit: false, shape: null, remaining: shapes };
  }
  return {
    hit: true,
    shape,
    remaining: shapes.filter((candidate) => candidate.id !== shape.id),
  };
}

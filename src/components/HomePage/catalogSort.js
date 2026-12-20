export const SORT_MODES = {
  DEFAULT: "default",
  TITLE: "title",
  DIFFICULTY: "difficulty",
};

const DIFFICULTY_ORDER = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

function compareTitles(a, b) {
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

/**
 * Return a sorted copy of `games` for the given sort mode.
 * "default" preserves the catalog's original order. Difficulty uses an
 * explicit Easy -> Medium -> Hard order (unknown values sort last) with a
 * deterministic title tie-breaker. The input array is never mutated.
 */
export function sortGames(games, sortMode) {
  if (sortMode === SORT_MODES.TITLE) {
    return [...games].sort(compareTitles);
  }
  if (sortMode === SORT_MODES.DIFFICULTY) {
    return [...games].sort((a, b) => {
      const rankA = DIFFICULTY_ORDER[a.difficulty] ?? Number.MAX_SAFE_INTEGER;
      const rankB = DIFFICULTY_ORDER[b.difficulty] ?? Number.MAX_SAFE_INTEGER;
      return rankA - rankB || compareTitles(a, b);
    });
  }
  return games;
}

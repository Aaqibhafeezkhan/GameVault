import { getStoredBest } from "../../utils/bestScore.js";

export const SORT_MODES = {
  DEFAULT: "default",
  TITLE: "title",
  DIFFICULTY: "difficulty",
  RECENTLY_PLAYED: "recently-played",
  RECENTLY_ADDED: "recently-added",
  PERSONAL_BEST: "personal-best",
};

export const DIFFICULTY_ORDER = {
  Easy: 0,
  Medium: 1,
  Hard: 2,
};

function compareTitles(a, b) {
  return a.title.localeCompare(b.title, undefined, { sensitivity: "base" });
}

/**
 * Return a sorted copy of `games` for the given sort mode.
 * "default" preserves catalog order. Difficulty sorts Easy -> Medium -> Hard.
 * Recently played follows the supplied newest-first slug list, then keeps
 * unplayed games in their incoming order. Personal best reads each saved score
 * once, highest first, preserving incoming order for ties and unscored games.
 * The input array is never mutated.
 */
export function sortGames(games, sortMode, recentSlugs = [], storage) {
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
  if (sortMode === SORT_MODES.RECENTLY_ADDED) {
    const added = ({ addedAt }) => {
      const time = typeof addedAt === "string" ? Date.parse(addedAt) : NaN;
      return Number.isFinite(time) ? time : -Infinity;
    };
    return [...games].sort((a, b) => added(b) - added(a) || compareTitles(a, b));
  }
  if (sortMode === SORT_MODES.PERSONAL_BEST) {
    return games
      .map((game, index) => ({ game, index, best: getStoredBest(game.title, storage) }))
      .sort((a, b) => b.best - a.best || a.index - b.index)
      .map(({ game }) => game);
  }
  if (sortMode === SORT_MODES.RECENTLY_PLAYED) {
    const recentRank = new Map();
    if (Array.isArray(recentSlugs)) {
      recentSlugs.forEach((slug, index) => {
        if (typeof slug === "string" && !recentRank.has(slug)) {
          recentRank.set(slug, index);
        }
      });
    }

    return games
      .map((game, index) => ({ game, index }))
      .sort((a, b) => {
        const rankA = recentRank.get(a.game.slug) ?? Number.MAX_SAFE_INTEGER;
        const rankB = recentRank.get(b.game.slug) ?? Number.MAX_SAFE_INTEGER;
        return rankA - rankB || a.index - b.index;
      })
      .map(({ game }) => game);
  }
  return games;
}

/**
 * Favorite games, stored locally as stable game slugs under one key so the
 * catalog and the game page always agree. `games` is the current catalog:
 * slugs for removed or renamed games are dropped instead of crashing a view.
 */
export const FAVORITES_STORAGE_KEY = "gv_favorite_games";

/** Valid favorite slugs from stored data, deduped, in stored order. */
export function normalizeFavoriteSlugs(stored, games) {
  if (!Array.isArray(stored)) return [];
  const known = Array.isArray(games)
    ? new Set(games.map((game) => game?.slug).filter((slug) => typeof slug === "string" && slug))
    : null;
  const seen = new Set();
  const slugs = [];
  for (const slug of stored) {
    if (typeof slug !== "string" || !slug || seen.has(slug)) continue;
    if (known && !known.has(slug)) continue;
    seen.add(slug);
    slugs.push(slug);
  }
  return slugs;
}

export function isFavoriteGame(stored, slug, games) {
  return normalizeFavoriteSlugs(stored, games).includes(slug);
}

/** Stored list with `slug` added, or removed when it was already a favorite. */
export function toggleFavoriteSlug(stored, slug, games) {
  const current = normalizeFavoriteSlugs(stored, games);
  if (typeof slug !== "string" || !slug) return current;
  return current.includes(slug)
    ? current.filter((favorite) => favorite !== slug)
    : [...current, slug];
}

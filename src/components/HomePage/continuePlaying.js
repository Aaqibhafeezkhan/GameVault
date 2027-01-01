/**
 * Continue Playing shelf data, derived from the stored recently-played
 * list (`gv_recent_games`: `{ slug, playedAt }` entries, newest first).
 * Stored data can be edited or damaged, so anything unusable is skipped
 * rather than breaking the catalog.
 */

export const CONTINUE_PLAYING_LIMIT = 6;

function entrySlug(entry) {
  if (typeof entry === "string") return entry;
  if (entry && typeof entry === "object" && typeof entry.slug === "string") {
    return entry.slug;
  }
  return null;
}

function entryPlayedAt(entry) {
  return entry && typeof entry === "object" && Number.isFinite(entry.playedAt)
    ? entry.playedAt
    : null;
}

/**
 * Games for the shelf: existing catalog metadata only, no duplicates,
 * most recently played first. Entries without a usable timestamp keep
 * their stored order after the timestamped ones.
 */
export function getContinuePlayingGames(games, stored, limit = CONTINUE_PLAYING_LIMIT) {
  if (!Array.isArray(games) || !Array.isArray(stored)) return [];
  const bySlug = new Map(games.map((game) => [game.slug, game]));
  const best = new Map();
  stored.forEach((entry, index) => {
    const slug = entrySlug(entry);
    if (!slug || !bySlug.has(slug)) return;
    const playedAt = entryPlayedAt(entry);
    const current = best.get(slug);
    if (!current || (playedAt !== null && (current.playedAt === null || playedAt > current.playedAt))) {
      best.set(slug, { game: bySlug.get(slug), playedAt, index: current ? current.index : index });
    }
  });
  return [...best.values()]
    .sort((a, b) => {
      if (a.playedAt !== null && b.playedAt !== null && a.playedAt !== b.playedAt) {
        return b.playedAt - a.playedAt;
      }
      if (a.playedAt !== null && b.playedAt === null) return -1;
      if (a.playedAt === null && b.playedAt !== null) return 1;
      return a.index - b.index;
    })
    .slice(0, limit)
    .map(({ game }) => game);
}

/**
 * Stored list with one game dismissed from the shelf. Only the
 * recently-played list changes; saved scores and progress live under
 * other keys and are untouched.
 */
export function dismissContinuePlayingGame(stored, slug) {
  if (!Array.isArray(stored)) return [];
  return stored.filter((entry) => entrySlug(entry) !== slug);
}

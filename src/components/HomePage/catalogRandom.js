/**
 * Pick one game from the currently filtered catalog results.
 * `random` is injectable so tests can make selection deterministic;
 * it defaults to Math.random. Returns null for empty/invalid input
 * so callers can simply do nothing instead of navigating nowhere.
 */
export function pickRandomGame(games, random = Math.random) {
  if (!Array.isArray(games) || games.length === 0) {
    return null;
  }
  const index = Math.min(
    games.length - 1,
    Math.max(0, Math.floor(random() * games.length)),
  );
  return games[index];
}

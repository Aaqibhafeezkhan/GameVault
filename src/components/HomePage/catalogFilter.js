import { DIFFICULTY_ORDER } from "./catalogSort.js";

export const PLAYER_MODES = {
  ALL: "all",
  SOLO: "solo",
  LOCAL_MULTIPLAYER: "local-multiplayer",
};

const KNOWN_PLAYER_MODES = [PLAYER_MODES.SOLO, PLAYER_MODES.LOCAL_MULTIPLAYER];

/**
 * The known player modes declared by a game, or null when its metadata is
 * missing or invalid. Unknown metadata must never hide a game, so callers
 * treat null as "visible under every player-mode filter".
 */
export function getPlayerModes(game) {
  if (!Array.isArray(game?.playerModes)) return null;
  const modes = game.playerModes.filter((mode) => KNOWN_PLAYER_MODES.includes(mode));
  return modes.length ? modes : null;
}

export const RECENT_ACTIVITY_FILTERS = {
  ALL: "all",
  IN_RECENT: "in-recent",
  NOT_IN_RECENT: "not-in-recent",
};

/** "All" plus the difficulties found in `games`, easiest first. */
export function getDifficulties(games) {
  const rank = (difficulty) => DIFFICULTY_ORDER[difficulty] ?? Number.MAX_SAFE_INTEGER;
  const found = new Set(games.map((game) => game.difficulty).filter(Boolean));
  return ["All", ...[...found].sort((a, b) => rank(a) - rank(b))];
}

/**
 * Filter `games` by category (or Favorites), difficulty, player mode,
 * recent activity, and case-insensitive search. `recentSlugs` is the
 * validated recent-games list; games missing from it are only classified
 * as "not in recent games". Games with unknown player-mode metadata stay
 * visible under every player-mode filter.
 */
export function filterGames(
  games,
  { search = "", category = "All", difficulty = "All", favoriteSlugs = [], recentActivity = RECENT_ACTIVITY_FILTERS.ALL, recentSlugs = [], playerMode = PLAYER_MODES.ALL } = {},
) {
  const query = String(search ?? "").trim().toLowerCase();
  const favSet = new Set(Array.isArray(favoriteSlugs) ? favoriteSlugs : []);
  const recentSet = new Set((Array.isArray(recentSlugs) ? recentSlugs : []).filter(slug => typeof slug === "string" && slug));

  return games.filter((g) => {
    const matchCat =
      category === "All" ||
      (category === "Favorites" ? favSet.has(g.slug) : g.category === category);
    if (!matchCat) return false;
    if (difficulty !== "All" && g.difficulty !== difficulty) return false;
    if (KNOWN_PLAYER_MODES.includes(playerMode)) {
      const modes = getPlayerModes(g);
      if (modes && !modes.includes(playerMode)) return false;
    }
    if (recentActivity === RECENT_ACTIVITY_FILTERS.IN_RECENT && !recentSet.has(g.slug)) return false;
    if (recentActivity === RECENT_ACTIVITY_FILTERS.NOT_IN_RECENT && recentSet.has(g.slug)) return false;
    if (!query) return true;

    return [g.title, g.description, g.category, g.difficulty].some((field) =>
      String(field ?? "").toLowerCase().includes(query),
    );
  });
}

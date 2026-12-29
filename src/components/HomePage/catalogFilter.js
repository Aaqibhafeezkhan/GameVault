import { DIFFICULTY_ORDER } from "./catalogSort.js";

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
 * Filter `games` by category (or Favorites), difficulty, recent activity, and
 * case-insensitive search. `recentSlugs` is the validated recent-games list;
 * games missing from it are only classified as "not in recent games".
 */
export function filterGames(
  games,
  { search = "", category = "All", difficulty = "All", favoriteSlugs = [], recentActivity = RECENT_ACTIVITY_FILTERS.ALL, recentSlugs = [] } = {},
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
    if (recentActivity === RECENT_ACTIVITY_FILTERS.IN_RECENT && !recentSet.has(g.slug)) return false;
    if (recentActivity === RECENT_ACTIVITY_FILTERS.NOT_IN_RECENT && recentSet.has(g.slug)) return false;
    if (!query) return true;

    return [g.title, g.description, g.category, g.difficulty].some((field) =>
      String(field ?? "").toLowerCase().includes(query),
    );
  });
}

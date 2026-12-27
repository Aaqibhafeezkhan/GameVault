import { DIFFICULTY_ORDER } from "./catalogSort.js";

/** "All" plus the difficulties found in `games`, easiest first. */
export function getDifficulties(games) {
  const rank = (difficulty) => DIFFICULTY_ORDER[difficulty] ?? Number.MAX_SAFE_INTEGER;
  const found = new Set(games.map((game) => game.difficulty).filter(Boolean));
  return ["All", ...[...found].sort((a, b) => rank(a) - rank(b))];
}

/**
 * Filter `games` by selected category (or Favorites), difficulty, and case-insensitive
 * search across title, description, category, and difficulty metadata.
 */
export function filterGames(
  games,
  { search = "", category = "All", difficulty = "All", favoriteSlugs = [] } = {},
) {
  const query = String(search ?? "").trim().toLowerCase();
  const favSet = new Set(Array.isArray(favoriteSlugs) ? favoriteSlugs : []);

  return games.filter((g) => {
    const matchCat =
      category === "All" ||
      (category === "Favorites" ? favSet.has(g.slug) : g.category === category);
    if (!matchCat) return false;
    if (difficulty !== "All" && g.difficulty !== difficulty) return false;
    if (!query) return true;

    return [g.title, g.description, g.category, g.difficulty].some((field) =>
      String(field ?? "").toLowerCase().includes(query),
    );
  });
}

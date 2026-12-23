/**
 * Filter `games` by selected category (or Favorites) and case-insensitive
 * search across title, description, category, and difficulty metadata.
 */
export function filterGames(
  games,
  { search = "", category = "All", favoriteSlugs = [] } = {},
) {
  const query = String(search ?? "").trim().toLowerCase();
  const favSet = new Set(Array.isArray(favoriteSlugs) ? favoriteSlugs : []);

  return games.filter((g) => {
    const matchCat =
      category === "All" ||
      (category === "Favorites" ? favSet.has(g.slug) : g.category === category);
    if (!matchCat) return false;
    if (!query) return true;

    return [g.title, g.description, g.category, g.difficulty].some((field) =>
      String(field ?? "").toLowerCase().includes(query),
    );
  });
}

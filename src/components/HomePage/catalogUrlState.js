import { SORT_MODES } from "./catalogSort.js";
import { PLAYER_MODES, RECENT_ACTIVITY_FILTERS } from "./catalogFilter.js";

export const CATALOG_URL_PARAMS = {
  SEARCH: "search",
  CATEGORY: "category",
  DIFFICULTY: "difficulty",
  SORT: "sort",
  RECENT: "recent",
  PLAYERS: "players",
};

export const DEFAULT_CATALOG_URL_STATE = {
  search: "",
  category: "All",
  difficulty: "All",
  sortMode: SORT_MODES.DEFAULT,
  recentActivity: RECENT_ACTIVITY_FILTERS.ALL,
  playerMode: PLAYER_MODES.ALL,
};

function toSearchParams(input) {
  if (input instanceof URLSearchParams) return input;
  if (typeof input === "string") {
    return new URLSearchParams(input.startsWith("?") ? input.slice(1) : input);
  }
  return new URLSearchParams();
}

function validCategories(categories) {
  return Array.isArray(categories)
    ? categories.filter((category) => typeof category === "string" && category)
    : [];
}

function validDifficulties(difficulties) {
  return Array.isArray(difficulties)
    ? difficulties.filter((difficulty) => typeof difficulty === "string" && difficulty)
    : [];
}

/**
 * Parse the shareable catalog view state (search, category, sort mode) from
 * URL query parameters. Unknown or invalid values fall back to the defaults,
 * so a hand-edited or outdated link can never break the catalog. Only the
 * view state is read here: favorites and recently-played data stay local.
 */
export function parseCatalogUrlState(input, categories = [], difficulties = []) {
  const params = toSearchParams(input);
  const allowedCategories = validCategories(categories);
  const allowedDifficulties = validDifficulties(difficulties);

  const rawCategory = params.get(CATALOG_URL_PARAMS.CATEGORY) ?? "";
  const category =
    allowedCategories.find(
      (candidate) => candidate.toLowerCase() === rawCategory.trim().toLowerCase(),
    ) ?? DEFAULT_CATALOG_URL_STATE.category;

  const rawDifficulty = (params.get(CATALOG_URL_PARAMS.DIFFICULTY) ?? "").trim().toLowerCase();
  const difficulty =
    allowedDifficulties.find((candidate) => candidate.toLowerCase() === rawDifficulty) ??
    DEFAULT_CATALOG_URL_STATE.difficulty;

  const rawSort = (params.get(CATALOG_URL_PARAMS.SORT) ?? "").trim().toLowerCase();
  const sortMode = Object.values(SORT_MODES).includes(rawSort)
    ? rawSort
    : DEFAULT_CATALOG_URL_STATE.sortMode;

  const rawRecent = (params.get(CATALOG_URL_PARAMS.RECENT) ?? "").trim().toLowerCase();
  const recentActivity = Object.values(RECENT_ACTIVITY_FILTERS).includes(rawRecent)
    ? rawRecent
    : DEFAULT_CATALOG_URL_STATE.recentActivity;

  const rawPlayerMode = (params.get(CATALOG_URL_PARAMS.PLAYERS) ?? "").trim().toLowerCase();
  const playerMode = Object.values(PLAYER_MODES).includes(rawPlayerMode)
    ? rawPlayerMode
    : DEFAULT_CATALOG_URL_STATE.playerMode;

  return {
    search: params.get(CATALOG_URL_PARAMS.SEARCH) ?? DEFAULT_CATALOG_URL_STATE.search,
    category,
    difficulty,
    sortMode,
    recentActivity,
    playerMode,
  };
}

/**
 * Serialize catalog view state into query parameters, omitting default or
 * empty values so the plain catalog URL stays clean. Unrelated parameters
 * already present in `baseParams` are preserved.
 */
export function serializeCatalogUrlState(state = {}, categories = [], baseParams, difficulties = []) {
  const params = new URLSearchParams(toSearchParams(baseParams));
  const allowedCategories = validCategories(categories);
  const allowedDifficulties = validDifficulties(difficulties);

  const search = typeof state.search === "string" ? state.search : "";
  if (search) {
    params.set(CATALOG_URL_PARAMS.SEARCH, search);
  } else {
    params.delete(CATALOG_URL_PARAMS.SEARCH);
  }

  const category = allowedCategories.includes(state.category)
    ? state.category
    : DEFAULT_CATALOG_URL_STATE.category;
  if (category !== DEFAULT_CATALOG_URL_STATE.category) {
    params.set(CATALOG_URL_PARAMS.CATEGORY, category);
  } else {
    params.delete(CATALOG_URL_PARAMS.CATEGORY);
  }

  const difficulty =
    allowedDifficulties.find((candidate) => candidate.toLowerCase() === String(state.difficulty ?? "All").trim().toLowerCase()) ??
    DEFAULT_CATALOG_URL_STATE.difficulty;
  if (difficulty !== DEFAULT_CATALOG_URL_STATE.difficulty) {
    params.set(CATALOG_URL_PARAMS.DIFFICULTY, difficulty);
  } else {
    params.delete(CATALOG_URL_PARAMS.DIFFICULTY);
  }

  const sortMode = Object.values(SORT_MODES).includes(state.sortMode)
    ? state.sortMode
    : DEFAULT_CATALOG_URL_STATE.sortMode;
  if (sortMode !== DEFAULT_CATALOG_URL_STATE.sortMode) {
    params.set(CATALOG_URL_PARAMS.SORT, sortMode);
  } else {
    params.delete(CATALOG_URL_PARAMS.SORT);
  }

  const recentActivity = Object.values(RECENT_ACTIVITY_FILTERS).includes(state.recentActivity)
    ? state.recentActivity
    : DEFAULT_CATALOG_URL_STATE.recentActivity;
  if (recentActivity !== DEFAULT_CATALOG_URL_STATE.recentActivity) {
    params.set(CATALOG_URL_PARAMS.RECENT, recentActivity);
  } else {
    params.delete(CATALOG_URL_PARAMS.RECENT);
  }

  const playerMode = Object.values(PLAYER_MODES).includes(state.playerMode)
    ? state.playerMode
    : DEFAULT_CATALOG_URL_STATE.playerMode;
  if (playerMode !== DEFAULT_CATALOG_URL_STATE.playerMode) {
    params.set(CATALOG_URL_PARAMS.PLAYERS, playerMode);
  } else {
    params.delete(CATALOG_URL_PARAMS.PLAYERS);
  }

  return params;
}

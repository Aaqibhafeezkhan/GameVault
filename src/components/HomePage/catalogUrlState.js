import { SORT_MODES } from "./catalogSort.js";

export const CATALOG_URL_PARAMS = {
  SEARCH: "search",
  CATEGORY: "category",
  SORT: "sort",
};

export const DEFAULT_CATALOG_URL_STATE = {
  search: "",
  category: "All",
  sortMode: SORT_MODES.DEFAULT,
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

/**
 * Parse the shareable catalog view state (search, category, sort mode) from
 * URL query parameters. Unknown or invalid values fall back to the defaults,
 * so a hand-edited or outdated link can never break the catalog. Only the
 * view state is read here: favorites and recently-played data stay local.
 */
export function parseCatalogUrlState(input, categories = []) {
  const params = toSearchParams(input);
  const allowedCategories = validCategories(categories);

  const rawCategory = params.get(CATALOG_URL_PARAMS.CATEGORY) ?? "";
  const category =
    allowedCategories.find(
      (candidate) => candidate.toLowerCase() === rawCategory.trim().toLowerCase(),
    ) ?? DEFAULT_CATALOG_URL_STATE.category;

  const rawSort = (params.get(CATALOG_URL_PARAMS.SORT) ?? "").trim().toLowerCase();
  const sortMode = Object.values(SORT_MODES).includes(rawSort)
    ? rawSort
    : DEFAULT_CATALOG_URL_STATE.sortMode;

  return {
    search: params.get(CATALOG_URL_PARAMS.SEARCH) ?? DEFAULT_CATALOG_URL_STATE.search,
    category,
    sortMode,
  };
}

/**
 * Serialize catalog view state into query parameters, omitting default or
 * empty values so the plain catalog URL stays clean. Unrelated parameters
 * already present in `baseParams` are preserved.
 */
export function serializeCatalogUrlState(state = {}, categories = [], baseParams) {
  const params = new URLSearchParams(toSearchParams(baseParams));
  const allowedCategories = validCategories(categories);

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

  const sortMode = Object.values(SORT_MODES).includes(state.sortMode)
    ? state.sortMode
    : DEFAULT_CATALOG_URL_STATE.sortMode;
  if (sortMode !== DEFAULT_CATALOG_URL_STATE.sortMode) {
    params.set(CATALOG_URL_PARAMS.SORT, sortMode);
  } else {
    params.delete(CATALOG_URL_PARAMS.SORT);
  }

  return params;
}

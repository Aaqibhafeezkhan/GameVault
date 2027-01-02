import { useState, useMemo, useEffect, useRef } from "react";
import { Link, useNavigate, useSearchParams } from "react-router-dom";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { gamesData } from "../../data/gamesData";
import { getStoredBest } from "../../utils/bestScore";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { SORT_MODES, sortGames } from "./catalogSort";
import { pickRandomGame } from "./catalogRandom";
import { filterGames, getDifficulties, PLAYER_MODES, RECENT_ACTIVITY_FILTERS } from "./catalogFilter";
import { parseCatalogUrlState, serializeCatalogUrlState } from "./catalogUrlState.js";
import ProgressBackup from "./ProgressBackup";
import { FAVORITES_STORAGE_KEY, normalizeFavoriteSlugs, toggleFavoriteSlug } from "../../utils/favorites";
import {
  CONTINUE_PLAYING_LIMIT,
  dismissContinuePlayingGame,
  getContinuePlayingGames,
} from "./continuePlaying.js";

const CATEGORIES = [
  "All",
  "Favorites",
  "Arcade",
  "Puzzle",
  "Card",
  "Word",
  "Reflex",
  "Strategy",
];
const DIFFICULTIES = getDifficulties(gamesData);
const DIFFICULTY_COLORS = {
  Easy: theme.colors.success,
  Medium: theme.colors.warning,
  Hard: theme.colors.danger,
};

export default function HomePage() {
  const navigate = useNavigate();
  const [searchParams, setSearchParams] = useSearchParams();
  // Restore the shareable catalog view (search/category/difficulty/sort) from the URL on
  // load; favorites and recently-played data stay in local storage only.
  const [initialUrlState] = useState(() =>
    parseCatalogUrlState(searchParams, CATEGORIES, DIFFICULTIES),
  );
  const lastWrittenParamsRef = useRef(searchParams.toString());
  const [search, setSearch] = useState(initialUrlState.search);
  const searchInputRef = useRef(null);
  const [category, setCategory] = useState(initialUrlState.category);
  const [difficulty, setDifficulty] = useState(initialUrlState.difficulty);
  const [sortMode, setSortMode] = useState(initialUrlState.sortMode);
  const [recentActivity, setRecentActivity] = useState(initialUrlState.recentActivity);
  const [playerMode, setPlayerMode] = useState(initialUrlState.playerMode);
  const [favorites, setFavorites] = useLocalStorage(FAVORITES_STORAGE_KEY, []);
  const [recentlyPlayed, setRecentlyPlayed] = useLocalStorage("gv_recent_games", []);
  const favoriteSlugs = normalizeFavoriteSlugs(favorites, gamesData);
  const recentGames = getContinuePlayingGames(gamesData, recentlyPlayed, Number.POSITIVE_INFINITY);
  const shelfGames = recentGames.slice(0, CONTINUE_PLAYING_LIMIT);
  const recentSlugs = recentGames.map(game => game.slug);
  const matches = useMemo(
    () => filterGames(gamesData, {
      search, category, difficulty, favoriteSlugs, recentActivity, recentSlugs, playerMode,
    }),
    [search, category, difficulty, favoriteSlugs.join("|"), recentActivity, recentSlugs.join("|"), playerMode],
  );
  // Score records are local, not catalog state. Read them when sorting the
  // rendered view so a rerender cannot retain a stale memoized score order.
  const filtered = sortGames(matches, sortMode, recentSlugs);

  // Keep the URL in step with the catalog view so it can be shared or
  // reloaded. Search typing replaces the current history entry; category and
  // sort changes push a new one, so Back/Forward restores the previous view.
  const updateCatalogState = (patch, { replace = false } = {}) => {
    const nextState = { search, category, difficulty, sortMode, recentActivity, playerMode, ...patch };
    setSearch(nextState.search);
    setCategory(nextState.category);
    setDifficulty(nextState.difficulty);
    setSortMode(nextState.sortMode);
    setRecentActivity(nextState.recentActivity);
    setPlayerMode(nextState.playerMode);
    const nextParams = serializeCatalogUrlState(nextState, CATEGORIES, searchParams, DIFFICULTIES);
    if (nextParams.toString() !== searchParams.toString()) {
      lastWrittenParamsRef.current = nextParams.toString();
      setSearchParams(nextParams, { replace });
    }
  };

  // Restore the catalog view when the URL changes outside our own writes,
  // e.g. browser Back/Forward navigation or a pasted shared link.
  useEffect(() => {
    const paramsString = searchParams.toString();
    if (paramsString === lastWrittenParamsRef.current) return;
    lastWrittenParamsRef.current = paramsString;
    const urlState = parseCatalogUrlState(searchParams, CATEGORIES, DIFFICULTIES);
    setSearch(urlState.search);
    setCategory(urlState.category);
    setDifficulty(urlState.difficulty);
    setSortMode(urlState.sortMode);
    setRecentActivity(urlState.recentActivity);
    setPlayerMode(urlState.playerMode);
  }, [searchParams]);

  useEffect(() => {
    const handleCatalogShortcut = (event) => {
      if (
        event.defaultPrevented ||
        event.metaKey ||
        event.ctrlKey ||
        event.altKey ||
        event.isComposing
      ) {
        return;
      }

      const target = event.target;
      const tagName = target?.tagName?.toUpperCase();
      const isEditing =
        target?.isContentEditable ||
        ["INPUT", "TEXTAREA", "SELECT"].includes(tagName);

      if (event.key === "/" && !isEditing) {
        event.preventDefault();
        searchInputRef.current?.focus();
        return;
      }

      if (
        event.key === "Escape" &&
        searchInputRef.current?.parentElement?.contains(document.activeElement) &&
        search
      ) {
        event.preventDefault();
        updateCatalogState({ search: "" }, { replace: true });
        searchInputRef.current?.focus();
      }
    };

    window.addEventListener("keydown", handleCatalogShortcut);
    return () => window.removeEventListener("keydown", handleCatalogShortcut);
  }, [search, category, difficulty, sortMode, recentActivity, playerMode, searchParams]);

  const clearSearch = () => {
    updateCatalogState({ search: "" }, { replace: true });
    searchInputRef.current?.focus();
  };

  const resetFilters = () =>
    updateCatalogState({ search: "", category: "All", difficulty: "All", sortMode: SORT_MODES.DEFAULT, recentActivity: RECENT_ACTIVITY_FILTERS.ALL, playerMode: PLAYER_MODES.ALL });

  // Picks only from the current filtered results, so search/category/difficulty/sort
  // are respected; does nothing when there are no results.
  const surpriseMe = () => {
    const game = pickRandomGame(filtered);
    if (game) navigate("/game/" + game.slug);
  };

  return (
    <SPage id="main-content" tabIndex={-1}>
      <SIntro>
        <SIntroCopy>
          <SEyebrow>YOUR ARCADE, YOUR WAY</SEyebrow>
          <STitle data-route-heading tabIndex={-1}>Pick a game. Make it count.</STitle>
          <SSubtitle>Quick games, familiar classics, and small challenges whenever you want a break.</SSubtitle>
        </SIntroCopy>
        <SIntroCount>
          <SCountValue>{gamesData.length}</SCountValue>
          <SCountLabel>games to play</SCountLabel>
        </SIntroCount>
      </SIntro>

      <SControls>
        <SSearchWrap>
          <SSearchIcon aria-hidden="true">⌕</SSearchIcon>
          <SSearch
            ref={searchInputRef}
            id="game-search"
            type="text"
            placeholder="Search games..."
            aria-label="Search games"
            aria-keyshortcuts="/"
            value={search}
            onChange={(e) => {
              const value = e.target.value;
              updateCatalogState({ search: value }, { replace: true });
            }}
          />
          {search ? (
            <SSearchClear type="button" aria-label="Clear search" onClick={clearSearch}>
              <span aria-hidden="true">×</span>
            </SSearchClear>
          ) : (
            <SSearchHint aria-hidden="true">Press <kbd>/</kbd></SSearchHint>
          )}
        </SSearchWrap>
        <SFilterRow role="group" aria-label="Category filters">
          {CATEGORIES.map((cat) => (
            <SFilterBtn
              key={cat}
              type="button"
              $active={category === cat}
              $color={theme.categories[cat] || theme.colors.accent}
              aria-pressed={category === cat}
              onClick={() => updateCatalogState({ category: cat })}
            >
              {cat}
            </SFilterBtn>
          ))}
        </SFilterRow>
        <SSortRow>
          <SSortLabel htmlFor="game-difficulty">Difficulty</SSortLabel>
          <SSortSelect
            id="game-difficulty"
            value={difficulty}
            onChange={(e) => updateCatalogState({ difficulty: e.target.value })}
          >
            {DIFFICULTIES.map((level) => <option key={level} value={level}>{level}</option>)}
          </SSortSelect>
          <SSortLabel htmlFor="game-sort">Sort games</SSortLabel>
          <SSortSelect
            id="game-sort"
            value={sortMode}
            onChange={(e) => updateCatalogState({ sortMode: e.target.value })}
          >
            <option value={SORT_MODES.DEFAULT}>Default order</option>
            <option value={SORT_MODES.TITLE}>Title (A–Z)</option>
            <option value={SORT_MODES.DIFFICULTY}>Difficulty (Easy to Hard)</option>
            <option value={SORT_MODES.RECENTLY_PLAYED}>Recently played</option>
            <option value={SORT_MODES.RECENTLY_ADDED}>Recently added</option>
            <option value={SORT_MODES.PERSONAL_BEST}>Personal best</option>
          </SSortSelect>
          <SSortLabel htmlFor="game-recent-activity">Recent activity</SSortLabel>
          <SSortSelect
            id="game-recent-activity"
            value={recentActivity}
            onChange={(e) => updateCatalogState({ recentActivity: e.target.value })}
          >
            <option value={RECENT_ACTIVITY_FILTERS.ALL}>All games</option>
            <option value={RECENT_ACTIVITY_FILTERS.IN_RECENT}>In recent games</option>
            <option value={RECENT_ACTIVITY_FILTERS.NOT_IN_RECENT}>Not in recent games</option>
          </SSortSelect>
          <SSortLabel htmlFor="game-player-mode">Players</SSortLabel>
          <SSortSelect
            id="game-player-mode"
            value={playerMode}
            onChange={(e) => updateCatalogState({ playerMode: e.target.value })}
          >
            <option value={PLAYER_MODES.ALL}>All games</option>
            <option value={PLAYER_MODES.SOLO}>Solo</option>
            <option value={PLAYER_MODES.LOCAL_MULTIPLAYER}>Local multiplayer</option>
          </SSortSelect>
        </SSortRow>
      </SControls>

      <ProgressBackup />

      <SResultsBar>
        <SResultCount role="status" aria-live="polite" aria-atomic="true">
          {filtered.length} game{filtered.length !== 1 ? "s" : ""}
        </SResultCount>
        <SResultsActions>
          <SSurprise
            type="button"
            onClick={surpriseMe}
            disabled={filtered.length === 0}
            aria-label="Surprise me: open a random game from the current results"
          >
            🎲 Surprise me
          </SSurprise>
          {(search || category !== "All" || difficulty !== "All" || sortMode !== SORT_MODES.DEFAULT || recentActivity !== RECENT_ACTIVITY_FILTERS.ALL || playerMode !== PLAYER_MODES.ALL) && <SClear onClick={resetFilters}>Reset filters</SClear>}
        </SResultsActions>
      </SResultsBar>

      <SRecentSection aria-label="Continue playing">
        <SRecentHeader>
          <SRecentHeading>Continue playing</SRecentHeading>
          {recentGames.length > 0 && (
            <SClear
              type="button"
              aria-label="Clear recently played games"
              onClick={() => setRecentlyPlayed([])}
            >
              Clear history
            </SClear>
          )}
        </SRecentHeader>
        {shelfGames.length > 0 ? (
          <SRecentList>
            {shelfGames.map(game => (
              <SRecentItem key={game.slug}>
                <SRecentLink to={'/game/' + game.slug}>{game.title}</SRecentLink>
                <SRecentDismiss
                  type="button"
                  aria-label={'Dismiss ' + game.title + ' from Continue playing'}
                  title={'Dismiss ' + game.title + ' from Continue playing'}
                  onClick={() => setRecentlyPlayed(previous => dismissContinuePlayingGame(previous, game.slug))}
                >
                  <span aria-hidden="true">×</span>
                </SRecentDismiss>
              </SRecentItem>
            ))}
          </SRecentList>
        ) : (
          <SRecentEmpty>Games you play will appear here, so you can jump back in.</SRecentEmpty>
        )}
      </SRecentSection>

      <SGrid>
        {filtered.map((game) => {
          const catColor =
            theme.categories[game.category] || theme.colors.accent;
          const best = getStoredBest(game.title);
          const isFavorite = favoriteSlugs.includes(game.slug);
          return (
            <SCard key={game.slug} $color={catColor}>
              <SCardLink to={'/game/' + game.slug} aria-label={'Play ' + game.title}>
                <SCardTop>
                  <SCardTitle>{game.title}</SCardTitle>
                  <SDiffBadge $diff={game.difficulty}>{game.difficulty}</SDiffBadge>
                </SCardTop>
                <SCardDesc>{game.description}</SCardDesc>
                <SCardBottom>
                  <SCategoryTag $color={catColor}>{game.category}</SCategoryTag>
                  <SPlayHint>Play <span aria-hidden="true">→</span></SPlayHint>
                  {best > 0 && <SBestScore>BEST {best}</SBestScore>}
                </SCardBottom>
              </SCardLink>
              <SFavoriteButton type="button"
                aria-label={isFavorite ? 'Remove ' + game.title + ' from favorites' : 'Add ' + game.title + ' to favorites'}
                aria-pressed={isFavorite}
                onClick={() => setFavorites(previous => toggleFavoriteSlug(previous, game.slug, gamesData))}
              >{isFavorite ? '★' : '☆'}</SFavoriteButton>
            </SCard>);
        })}
      </SGrid>
      {filtered.length === 0 && <SEmpty><p>No games match these filters.</p><SClear onClick={resetFilters}>Clear filters</SClear></SEmpty>}
    </SPage>
  );
}

const SPage = styled.main`
  max-width: 1400px;
  margin: 0 auto;
  padding: ${theme.space[6]}px ${theme.space[4]}px ${theme.space[7]}px;
  width: 100%;
`;

const SIntro = styled.header`
  display: flex;
  align-items: flex-end;
  justify-content: space-between;
  gap: ${theme.space[5]}px;
  padding: ${theme.space[4]}px 0 ${theme.space[5]}px;
`;

const SIntroCopy = styled.div`
  max-width: 760px;
`;

const SEyebrow = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  font-weight: 600;
  color: ${theme.colors.accent};
  letter-spacing: 0.14em;
  margin-bottom: ${theme.space[2]}px;
`;

const STitle = styled.h1`
  font-family: ${theme.font.display};
  font-size: clamp(2rem, 4vw, 3.25rem);
  line-height: 1.08;
  letter-spacing: -0.04em;
  color: ${theme.colors.text};
  margin-bottom: ${theme.space[2]}px;
`;

const SSubtitle = styled.p`
  color: ${theme.colors.textMuted};
  font-size: 0.98rem;
  line-height: 1.65;
  max-width: 620px;
`;

const SIntroCount = styled.div`
  min-width: 118px;
  padding: ${theme.space[3]}px ${theme.space[4]}px;
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  box-shadow: ${theme.shadows.card};
  text-align: center;
`;

const SCountValue = styled.div`
  font-family: ${theme.font.display};
  font-size: 1.7rem;
  font-weight: 700;
  color: ${theme.colors.accent};
`;

const SCountLabel = styled.div`
  color: ${theme.colors.textMuted};
  font-size: 0.68rem;
  margin-top: 2px;
`;

const SControls = styled.div`
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  padding: ${theme.space[3]}px;
  box-shadow: ${theme.shadows.card};
  display: flex;
  flex-direction: column;
  gap: ${theme.space[3]}px;
  margin-bottom: ${theme.space[4]}px;
`;

const SSearchWrap = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.space[2]}px;
  background: ${theme.colors.bg};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.md};
  padding: 0 ${theme.space[3]}px;
  transition: border-color 150ms ease-out, box-shadow 150ms ease-out;
  &:focus-within {
    border-color: ${theme.colors.accent};
    box-shadow: 0 0 0 3px rgba(101, 88, 211, 0.2);
  }
`;

const SSearchIcon = styled.span`
  color: ${theme.colors.textMuted};
  font-size: 1.25rem;
  line-height: 1;
`;

const SSearch = styled.input`
  width: 100%;
  min-width: 0;
  flex: 1;
  background: transparent;
  border: 0;
  color: ${theme.colors.text};
  padding: ${theme.space[3]}px 0;
  font-size: 0.95rem;
  outline: none;

  &::placeholder {
    color: ${theme.colors.textMuted};
  }

  &:focus-visible {
    outline: none;
  }
`;

const SSearchClear = styled.button`
  display: inline-flex;
  align-items: center;
  justify-content: center;
  flex: 0 0 auto;
  width: 36px;
  height: 36px;
  border-radius: 50%;
  color: ${theme.colors.textMuted};
  font-size: 1.35rem;
  line-height: 1;

  &:hover {
    background: ${theme.colors.surfaceAlt};
    color: ${theme.colors.text};
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }

  @media (max-width: 420px), (pointer: coarse) {
    min-width: 44px;
    min-height: 44px;
  }
`;

const SSearchHint = styled.span`
  flex: 0 0 auto;
  color: ${theme.colors.textMuted};
  font-family: ${theme.font.mono};
  font-size: 0.65rem;
  white-space: nowrap;

  kbd {
    display: inline-block;
    min-width: 20px;
    padding: 3px 5px;
    text-align: center;
    border: 1px solid ${theme.colors.border};
    border-radius: 4px;
    background: ${theme.colors.surface};
    font: inherit;
  }

  @media (max-width: 599px) {
    display: none;
  }
`;

const SFilterRow = styled.div`
  display: flex;
  gap: ${theme.space[2]}px;
  flex-wrap: wrap;
`;

const SFilterBtn = styled.button`
  background: ${(props) =>
    props.$active ? `${props.$color}16` : theme.colors.bg};
  border: 1px solid
    ${(props) => (props.$active ? `${props.$color}66` : theme.colors.border)};
  color: ${(props) =>
    props.$active ? props.$color : theme.colors.textMuted};
  border-radius: 999px;
  padding: 7px 13px;
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 150ms ease-out, background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out;

  &:hover {
    border-color: ${(props) => props.$color};
    color: ${(props) => props.$color};
    transform: translateY(-1px);
    @media (prefers-reduced-motion: reduce) {
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid ${(props) => props.$color || theme.colors.accent};
    outline-offset: 2px;
  }
  @media (max-width: 420px), (pointer: coarse) {
    min-height: 44px;
    min-width: 44px;
  }
`;

const SSortRow = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.space[2]}px;
  flex-wrap: wrap;
`;

const SSortLabel = styled.label`
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  font-weight: 600;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.05em;
`;

const SSortSelect = styled.select`
  background: ${theme.colors.bg};
  border: 1px solid ${theme.colors.border};
  border-radius: 999px;
  color: ${theme.colors.text};
  padding: 7px 13px;
  font-size: 0.82rem;
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
  @media (max-width: 420px), (pointer: coarse) {
    min-height: 44px;
  }
`;

const SResultsBar = styled.div`
  display: flex;
  justify-content: space-between;
  align-items: center;
  min-height: 30px;
  margin-bottom: ${theme.space[2]}px;
`;

const SResultCount = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.05em;
`;

const SClear = styled.button`
  color: ${theme.colors.accent};
  font-size: 0.72rem;
  font-weight: 600;
  background: transparent;
  border: none;
  cursor: pointer;

  &:hover {
    text-decoration: underline;
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
    border-radius: 2px;
  }
`;

const SResultsActions = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.space[3]}px;
`;

const SSurprise = styled.button`
  background: ${theme.colors.bg};
  border: 1px solid ${theme.colors.accent}66;
  color: ${theme.colors.accent};
  border-radius: 999px;
  padding: 7px 13px;
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  font-weight: 600;
  cursor: pointer;
  transition: transform 150ms ease-out, background 150ms ease-out, color 150ms ease-out, border-color 150ms ease-out;

  &:hover:not(:disabled) {
    border-color: ${theme.colors.accent};
    transform: translateY(-1px);
    @media (prefers-reduced-motion: reduce) {
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.45;
    cursor: not-allowed;
  }

  @media (max-width: 420px), (pointer: coarse) {
    min-height: 44px;
    min-width: 44px;
  }
`;

const SGrid = styled.div`
  display: grid;
  grid-template-columns: repeat(4, 1fr);
  gap: ${theme.space[4]}px;
  @media (max-width: 1199px) {
    grid-template-columns: repeat(3, 1fr);
  }
  @media (max-width: 899px) {
    grid-template-columns: repeat(2, 1fr);
  }
  @media (max-width: 599px) {
    grid-template-columns: 1fr;
  }
`;

const SCard = styled.article`
  position: relative;
  overflow: hidden;
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-top: 3px solid ${(props) => props.$color};
  border-radius: ${theme.radius.md};
  padding: ${theme.space[4]}px;
  min-height: 176px;
  cursor: pointer;
  display: flex;
  flex-direction: column;
  gap: ${theme.space[3]}px;
  text-decoration: none;
  box-shadow: ${theme.shadows.card};
  transition: transform 160ms ease-out, box-shadow 160ms ease-out, border-color 160ms ease-out;

  &:hover {
    transform: translateY(-3px);
    @media (prefers-reduced-motion: reduce) {
      transform: none;
    }
    box-shadow: ${theme.shadows.cardHover};
    border-color: ${(props) => `${props.$color}55`};
  }

  &:focus-visible {
    outline: 2px solid ${(props) => props.$color};
    outline-offset: 2px;
  }
`;

const SCardLink = styled(Link)`
  display: flex; flex: 1; min-width: 0; flex-direction: column; gap: ${theme.space[3]}px; text-decoration: none;
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 3px; border-radius: ${theme.radius.sm}; }
`;
const SFavoriteButton = styled.button`
  position: absolute; top: ${theme.space[3]}px; right: ${theme.space[3]}px; z-index: 1;
  width: 34px; height: 34px; border: 1px solid ${theme.colors.border}; border-radius: 50%;
  background: ${theme.colors.surface}; color: ${theme.colors.accent}; font-size: 1.1rem;
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 2px; }
`;
const SRecentSection = styled.section`margin: 0 0 ${theme.space[4]}px;`;
const SRecentHeader = styled.div`display: flex; align-items: center; justify-content: space-between; gap: ${theme.space[2]}px; margin-bottom: ${theme.space[2]}px;`;
const SRecentHeading = styled.h2`font-family: ${theme.font.display}; font-size: 1rem; color: ${theme.colors.text};`;
const SRecentList = styled.div`display: flex; flex-wrap: wrap; gap: ${theme.space[2]}px; padding-bottom: 4px;`;
const SRecentItem = styled.span`
  display: inline-flex; align-items: stretch; max-width: 100%;
  border: 1px solid ${theme.colors.border}; border-radius: 999px;
  background: ${theme.colors.surface};
`;
const SRecentLink = styled(Link)`
  padding: 8px 4px 8px 12px; color: ${theme.colors.textMuted}; font-size: .78rem;
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 2px; border-radius: 999px; }
`;
const SRecentDismiss = styled.button`
  padding: 8px 10px 8px 4px; border: 0; background: none; cursor: pointer;
  color: ${theme.colors.textMuted}; font-size: .9rem; line-height: 1;
  &:focus-visible { outline: 2px solid ${theme.colors.accent}; outline-offset: 2px; border-radius: 999px; }
`;
const SRecentEmpty = styled.p`color: ${theme.colors.textMuted}; font-size: .82rem;`;

const SCardTop = styled.div`
  /* Keeps the title and badge clear of the favorite button. */
  padding-right: 38px;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: ${theme.space[2]}px;
`;

const SCardTitle = styled.h2`
  font-family: ${theme.font.display};
  font-weight: 650;
  font-size: 1.05rem;
  color: ${theme.colors.text};
  line-height: 1.3;
`;

const SDiffBadge = styled.span`
  font-family: ${theme.font.mono};
  font-size: 0.58rem;
  font-weight: 600;
  padding: 4px 7px;
  border-radius: 999px;
  background: ${(props) => `${DIFFICULTY_COLORS[props.$diff]}18`};
  color: ${(props) => DIFFICULTY_COLORS[props.$diff]};
  white-space: nowrap;
  flex-shrink: 0;
`;

const SCardDesc = styled.p`
  font-size: 0.82rem;
  color: ${theme.colors.textMuted};
  line-height: 1.6;
  flex: 1;
`;

const SCardBottom = styled.div`
  display: flex;
  align-items: center;
  gap: ${theme.space[2]}px;
  min-height: 18px;
`;

const SCategoryTag = styled.span`
  font-family: ${theme.font.mono};
  font-size: 0.6rem;
  font-weight: 600;
  text-transform: uppercase;
  letter-spacing: 0.1em;
  color: ${(props) => props.$color};
`;

const SPlayHint = styled.span`
  margin-left: auto;
  font-size: 0.7rem;
  font-weight: 600;
  color: ${theme.colors.accent};
  opacity: 0;
  transform: translateX(-4px);
  transition: opacity 150ms ease-out, transform 150ms ease-out;
  @media (prefers-reduced-motion: reduce) {
    transform: none;
  }
  ${SCard}:hover &, ${SCard}:focus-visible & {
    opacity: 1;
    transform: translateX(0);
  }
  span {
    margin-left: 2px;
  }
`;

const SBestScore = styled.span`
  font-family: ${theme.font.mono};
  font-size: 0.58rem;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.06em;
`;

const SEmpty = styled.div`
  text-align: center;
  padding: ${theme.space[7]}px;
  background: ${theme.colors.surface};
  border: 1px dashed ${theme.colors.border};
  border-radius: ${theme.radius.md};
  color: ${theme.colors.textMuted};
  font-size: 0.9rem;
`;
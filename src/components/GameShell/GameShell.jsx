import { Fragment, createContext, useContext, useState, useCallback, useEffect, useRef } from "react";
import { Link, useLocation, useNavigate } from "react-router-dom";
import styled from "styled-components";
import { theme } from "../../styles/theme";
import { useLocalStorage } from "../../hooks/useLocalStorage";
import { getStoredBest, recordBestScore, resetBestScore as resetStoredBest } from "../../utils/bestScore";
import { FAVORITES_STORAGE_KEY, isFavoriteGame, toggleFavoriteSlug } from "../../utils/favorites";
import { gamesData } from "../../data/gamesData";
import { DEFAULT_VOLUME, normalizeVolume } from "../../utils/volume";
import { getAudioContextClass } from "../../utils/webAudio";
import { clearRecentRuns, downloadRecentRuns, getRecentRuns, recordCompletedRun } from "../../utils/gameHistory";

const GameShellContext = createContext(null);

export function useGameShell() {
  return useContext(GameShellContext);
}

const MODAL_OVERLAY_Z = 200;
const AUDIO_UNAVAILABLE = "Sound is unavailable in this browser";
const RUN_DATE_FORMAT = new Intl.DateTimeFormat(undefined, { dateStyle: "medium", timeStyle: "short" });
const SLIDER_KEYS = ["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "Home", "End", "PageUp", "PageDown"];
const FOCUSABLE_SELECTOR =
  'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])';

// Registered before HashRouter installs its own popstate listener so an active
// game can stop a browser Back/Forward navigation before the route changes.
let installedHistoryGuard = false;
let activeHistoryGuard = null;

function installHistoryGuard() {
  if (installedHistoryGuard || typeof window === "undefined" || typeof window.addEventListener !== "function") return;
  installedHistoryGuard = true;
  window.addEventListener("popstate", (event) => {
    if (activeHistoryGuard) activeHistoryGuard(event);
  });
}
installHistoryGuard();

function currentHashPath() {
  if (typeof window === "undefined" || !window.location) return null;
  const hash = window.location.hash || "";
  return hash.slice(1) || "/";
}

function currentHistoryIndex() {
  if (typeof window === "undefined") return null;
  const index = window.history?.state?.idx;
  return typeof index === "number" ? index : null;
}

export default function GameShell({ title, slug, children, instructions }) {
  const [score, setScore] = useState(0);
  const [round, setRound] = useState(0);
  const latestScoreRef = useRef(0);
  const [gameOver, setGameOver] = useState(false);
  const [statusAnnouncement, setStatusAnnouncement] = useState("");
  const [recentRuns, setRecentRuns] = useState([]);
  const recordedRunRef = useRef(false);
  // null while the recent-runs view is closed.
  const [historyView, setHistoryView] = useState(null);
  const historyOpen = historyView !== null;
  const confirmingClear = Boolean(historyView?.confirming);
  const confirmingReset = Boolean(historyView?.confirmingReset);
  const [paused, setPaused] = useState(false);
  const [soundEnabled, setSoundEnabled] = useLocalStorage("gv_sound_enabled", true);
  const [storedVolume, setStoredVolume] = useLocalStorage("gv_master_volume", DEFAULT_VOLUME);
  const volume = normalizeVolume(storedVolume);
  // Not stored: the browser can offer sound again on the next visit.
  const [audioAvailable, setAudioAvailable] = useState(() => Boolean(getAudioContextClass()));
  const reportAudioUnavailable = useCallback(() => setAudioAvailable(false), []);
  const [pauseOnFocusLoss, setPauseOnFocusLoss] = useLocalStorage("gv_pause_on_focus_loss", true);
  const [highContrast, setHighContrast] = useLocalStorage("gv_high_contrast", false);
  const [favorites, setFavorites] = useLocalStorage(FAVORITES_STORAGE_KEY, []);
  const isFavorite = slug ? isFavoriteGame(favorites, slug, gamesData) : false;
  const [confirmExitOpen, setConfirmExitOpen] = useState(false);
  const shellRef = useRef(null);
  const [isFullscreen, setIsFullscreen] = useState(false);
  const isFullscreenRef = useRef(isFullscreen);
  isFullscreenRef.current = isFullscreen;
  const fullscreenSupported = typeof document !== "undefined" && document.fullscreenEnabled === true;
  const pendingNavigationRef = useRef(null);
  const pendingHistoryDeltaRef = useRef(null);
  const restoringHistoryRef = useRef(false);
  const allowNextPopStateRef = useRef(false);
  const historyIndexRef = useRef(currentHistoryIndex());
  const gameOverRef = useRef(gameOver);
  gameOverRef.current = gameOver;
  const autoPausedRef = useRef(false);
  const navigate = useNavigate();
  const location = useLocation();
  const currentPath = `${location.pathname}${location.search}${location.hash}`;
  const currentPathRef = useRef(currentPath);
  currentPathRef.current = currentPath;
  const [best, setBest] = useState(() => getStoredBest(title));
  const modalOpen = paused || gameOver || confirmExitOpen || historyOpen;
  const modalRef = useRef(null);
  const pauseButtonRef = useRef(null);
  const returnFocusRef = useRef(null);

  const handleSetScore = useCallback(
    (val) => {
      // Game handlers can award several scores before React renders again.
      const newScore = typeof val === "function" ? val(latestScoreRef.current) : val;
      latestScoreRef.current = newScore;
      setScore(newScore);
      if (newScore > best) {
        const candidate = recordBestScore(title, newScore);
        setBest((previous) => Math.max(previous, candidate));
      }
    },
    [best, title],
  );

  const handleSetGameOver = useCallback((val) => {
    const nextGameOver = typeof val === "function" ? val(gameOver) : val;
    setGameOver(nextGameOver);
    if (nextGameOver) {
      setPaused(true);
      setHistoryView(null);
    }
    else setStatusAnnouncement("");
  }, [gameOver]);

  const handleRestart = useCallback(() => {
    latestScoreRef.current = 0;
    autoPausedRef.current = false;
    setRound((previous) => previous + 1);
    setScore(0);
    setGameOver(false);
    setStatusAnnouncement("");
    setPaused(false);
    setHistoryView(null);
  }, []);

  const openHistory = () => setHistoryView({ runs: getRecentRuns(title), confirming: false, confirmingReset: false, error: "" });

  const clearHistory = () => {
    const cleared = clearRecentRuns(title);
    if (cleared) setRecentRuns([]);
    setHistoryView((view) => ({
      runs: cleared ? [] : view.runs,
      confirming: false,
      confirmingReset: false,
      error: cleared ? "" : "Run history could not be cleared.",
    }));
  };

  const resetBest = () => {
    const reset = resetStoredBest(title);
    if (reset) setBest(0);
    setHistoryView((view) => ({
      ...view,
      confirmingReset: false,
      error: reset ? "" : "Best score could not be reset.",
    }));
  };

  const exportHistory = () => {
    const exported = downloadRecentRuns(title, historyView.runs);
    setHistoryView((view) => ({ ...view, error: exported ? "" : "Run history could not be exported." }));
  };

  useEffect(() => {
    if (!gameOver) {
      recordedRunRef.current = false;
      return;
    }
    if (recordedRunRef.current) return;
    recordedRunRef.current = true;
    setRecentRuns(recordCompletedRun(title, score));
  }, [gameOver, score, title]);

  useEffect(() => {
    const handlePauseShortcut = event => {
      if (event.key.toLowerCase() !== "p" || gameOver || historyOpen) return;
      const target = event.target;
      const tagName = target?.tagName?.toUpperCase();
      if (target?.isContentEditable || ["INPUT", "TEXTAREA", "SELECT", "BUTTON"].includes(tagName)) return;
      event.preventDefault();
      setPaused(value => !value);
    };
    window.addEventListener("keydown", handlePauseShortcut);
    return () => window.removeEventListener("keydown", handlePauseShortcut);
  }, [gameOver, historyOpen]);

  useEffect(() => {
    if (!pauseOnFocusLoss) return undefined;

    const handleVisibilityChange = () => {
      if (document.hidden) {
        if (!paused && !gameOver) {
          autoPausedRef.current = true;
          setPaused(true);
        }
        return;
      }

      if (autoPausedRef.current) {
        autoPausedRef.current = false;
        setPaused(false);
      }
    };

    document.addEventListener("visibilitychange", handleVisibilityChange);
    return () => document.removeEventListener("visibilitychange", handleVisibilityChange);
  }, [paused, gameOver, pauseOnFocusLoss]);

  useEffect(() => {
    const handleNavigationClick = event => {
      if (
        event.defaultPrevented ||
        event.button !== 0 ||
        event.metaKey ||
        event.ctrlKey ||
        event.shiftKey ||
        event.altKey ||
        gameOver
      ) return;

      const anchor = event.composedPath().find(
        element => element instanceof HTMLAnchorElement && element.getAttribute("href")
      );
      if (!anchor || anchor.target === "_blank" || anchor.hasAttribute("download")) return;

      const href = anchor.getAttribute("href");
      if (!href.startsWith("#/")) return;

      const currentPath = window.location.hash.slice(1) || "/";
      const nextPath = href.slice(1);
      if (nextPath === currentPath) return;

      event.preventDefault();
      event.stopPropagation();
      pendingNavigationRef.current = nextPath;
      setConfirmExitOpen(true);
    };

    document.addEventListener("click", handleNavigationClick, true);
    return () => document.removeEventListener("click", handleNavigationClick, true);
  }, [gameOver]);

  useEffect(() => {
    installHistoryGuard();
    historyIndexRef.current = currentHistoryIndex();

    const handlePopState = (event) => {
      if (allowNextPopStateRef.current) {
        allowNextPopStateRef.current = false;
        return;
      }
      if (restoringHistoryRef.current) {
        restoringHistoryRef.current = false;
        event.stopImmediatePropagation?.();
        historyIndexRef.current = currentHistoryIndex();
        return;
      }
      if (gameOverRef.current) {
        historyIndexRef.current = currentHistoryIndex();
        return;
      }
      const nextPath = currentHashPath();
      const previousPath = currentPathRef.current;
      if (!nextPath || nextPath === previousPath) {
        historyIndexRef.current = currentHistoryIndex();
        return;
      }
      const nextIndex = currentHistoryIndex();
      const previousIndex = historyIndexRef.current;
      let delta = nextIndex !== null && previousIndex !== null ? nextIndex - previousIndex : null;
      if (delta === 0) delta = null;

      // Keep HashRouter from handling this popstate until the user confirms.
      event.stopImmediatePropagation?.();
      if (delta !== null && typeof window.history?.go === "function") {
        restoringHistoryRef.current = true;
        window.history.go(-delta);
      } else if (typeof window.history?.replaceState === "function" && previousPath) {
        window.history.replaceState(window.history.state, "", `#${previousPath}`);
      }
      pendingNavigationRef.current = nextPath;
      pendingHistoryDeltaRef.current = delta;
      setConfirmExitOpen(true);
    };

    activeHistoryGuard = handlePopState;
    return () => {
      if (activeHistoryGuard === handlePopState) activeHistoryGuard = null;
    };
  }, []);

  useEffect(() => {
    if (!modalOpen) return undefined;

    returnFocusRef.current = document.activeElement;
    const modal = modalRef.current;
    const focusable = modal?.querySelectorAll(FOCUSABLE_SELECTOR) ?? [];
    (focusable[0] ?? modal)?.focus();

    const handleKeyDown = (event) => {
      if (event.key === "Escape" && confirmExitOpen) {
        event.preventDefault();
        pendingNavigationRef.current = null;
        pendingHistoryDeltaRef.current = null;
        setConfirmExitOpen(false);
        return;
      }
      if (event.key === "Escape" && historyOpen) {
        event.preventDefault();
        setHistoryView((view) => (view?.confirming || view?.confirmingReset) ? { ...view, confirming: false, confirmingReset: false } : null);
        return;
      }
      if (event.key !== "Tab" || !modalRef.current) return;

      const items = Array.from(
        modalRef.current.querySelectorAll(FOCUSABLE_SELECTOR),
      ).filter((element) => element.getClientRects().length > 0);
      if (items.length === 0) {
        event.preventDefault();
        modalRef.current.focus();
        return;
      }

      const first = items[0];
      const last = items[items.length - 1];
      const active = document.activeElement;

      if (event.shiftKey && (active === first || !modalRef.current.contains(active))) {
        event.preventDefault();
        last.focus();
      } else if (!event.shiftKey && (active === last || !modalRef.current.contains(active))) {
        event.preventDefault();
        first.focus();
      }
    };

    document.addEventListener("keydown", handleKeyDown);
    return () => {
      document.removeEventListener("keydown", handleKeyDown);
      const target = returnFocusRef.current;
      if (typeof HTMLElement !== "undefined" && target instanceof HTMLElement && target.isConnected) target.focus();
    };
  }, [modalOpen, confirmExitOpen, historyOpen, confirmingClear, confirmingReset]);

  const toggleFullscreen = useCallback(() => {
    if (!fullscreenSupported) return;
    if (document.fullscreenElement) {
      document.exitFullscreen?.()?.catch?.(() => {});
    } else {
      shellRef.current?.requestFullscreen?.()?.catch?.(() => {});
    }
  }, [fullscreenSupported]);

  useEffect(() => {
    if (!fullscreenSupported) return undefined;

    const handleFullscreenChange = () => {
      setIsFullscreen(Boolean(shellRef.current) && document.fullscreenElement === shellRef.current);
    };
    document.addEventListener("fullscreenchange", handleFullscreenChange);
    return () => {
      document.removeEventListener("fullscreenchange", handleFullscreenChange);
      // Refs are already detached by the time this cleanup runs on unmount,
      // so rely on the ref mirroring state rather than comparing elements.
      if (isFullscreenRef.current) {
        document.exitFullscreen?.()?.catch?.(() => {});
      }
    };
  }, [fullscreenSupported]);

  const confirmExit = useCallback(() => {
    const destination = pendingNavigationRef.current;
    const historyDelta = pendingHistoryDeltaRef.current;
    pendingNavigationRef.current = null;
    pendingHistoryDeltaRef.current = null;
    setConfirmExitOpen(false);
    if (historyDelta !== null && typeof window.history?.go === "function") {
      allowNextPopStateRef.current = true;
      window.history.go(historyDelta);
    } else if (destination) navigate(destination);
  }, [navigate]);

  const ctx = {
    score,
    setScore: handleSetScore,
    best,
    gameOver,
    setGameOver: handleSetGameOver,
    setStatusAnnouncement,
    // Games stop while the recent-runs view is open, without losing the pause choice.
    paused: paused || historyOpen,
    modalOpen,
    setPaused,
    soundEnabled: Boolean(soundEnabled),
    volume,
    audioAvailable,
    reportAudioUnavailable,
  };

  return (
    <GameShellContext.Provider value={ctx}>
      <SShell ref={shellRef} id="main-content" tabIndex={-1} data-high-contrast={highContrast ? "true" : undefined}>
        <SBackground aria-hidden={modalOpen}>
          <STopBar data-contrast-surface>
            <SGameTitle data-route-heading tabIndex={-1}>{title}</SGameTitle>
            <SMetaRow>
              <SMetaItem>
                <SMetaLabel>SCORE</SMetaLabel>
                <SMetaValue>{score}</SMetaValue>
              </SMetaItem>
              <SMetaItem>
                <SMetaLabel>BEST</SMetaLabel>
                <SMetaValue>{best}</SMetaValue>
              </SMetaItem>
            </SMetaRow>
            <SControls data-contrast-controls>
              <SIconBtn
                type="button"
                title={audioAvailable ? (soundEnabled ? "Mute" : "Unmute") : AUDIO_UNAVAILABLE}
                aria-label="Mute sound"
                aria-pressed={!soundEnabled}
                onClick={() => setSoundEnabled((enabled) => !enabled)}
                disabled={!audioAvailable}
              >
                {soundEnabled && audioAvailable ? "🔊" : "🔇"}
              </SIconBtn>
              <SVolume
                type="range"
                min="0"
                max="100"
                step="5"
                title={audioAvailable ? `Volume: ${volume}%` : AUDIO_UNAVAILABLE}
                aria-label="Master volume"
                aria-valuetext={`${volume}%`}
                value={volume}
                disabled={!audioAvailable}
                onChange={(event) => setStoredVolume(normalizeVolume(event.target.valueAsNumber))}
                // Games listen for these keys on the window and would move or cancel them.
                onKeyDown={(event) => { if (SLIDER_KEYS.includes(event.key)) event.stopPropagation(); }}
              />
              {!audioAvailable && (
                <SAudioNote data-contrast-text>Sound unavailable</SAudioNote>
              )}
              <SIconBtn
                type="button"
                title={pauseOnFocusLoss ? "Disable pause when tab is hidden" : "Enable pause when tab is hidden"}
                aria-label="Pause game when tab is hidden"
                aria-pressed={pauseOnFocusLoss}
                onClick={() => setPauseOnFocusLoss(value => !value)}
              >
                {pauseOnFocusLoss ? "◉" : "◎"}
              </SIconBtn>
              <SIconBtn
                type="button"
                title={highContrast ? "Disable high-contrast game interface" : "Enable high-contrast game interface"}
                aria-label="High-contrast game interface"
                aria-pressed={Boolean(highContrast)}
                onClick={() => setHighContrast(value => !value)}
              >
                ◐
              </SIconBtn>
              <SIconBtn
                type="button"
                title={
                  fullscreenSupported
                    ? (isFullscreen ? "Exit fullscreen" : "Enter fullscreen")
                    : "Fullscreen is unavailable in this browser"
                }
                aria-label="Toggle fullscreen"
                aria-pressed={isFullscreen}
                onClick={toggleFullscreen}
                disabled={!fullscreenSupported}
              >
                {isFullscreen ? "⤡" : "⛶"}
              </SIconBtn>
              <SIconBtn
                ref={pauseButtonRef}
                type="button"
                title={paused ? "Resume" : "Pause"}
                aria-label="Pause game"
                aria-pressed={paused}
                onClick={() => setPaused((value) => !value)}
                disabled={gameOver}
              >
                {paused && !gameOver ? "▶" : "⏸"}
              </SIconBtn>
              <SIconBtn
                type="button"
                title="Recent runs"
                aria-label="Recent runs"
                aria-haspopup="dialog"
                onClick={openHistory}
                disabled={gameOver}
              >
                <span aria-hidden="true">🕘</span>
              </SIconBtn>
              <SIconBtn
                type="button"
                title="Restart"
                aria-label="Restart game"
                onClick={handleRestart}
              >
                ↺
              </SIconBtn>
              {slug && (
                <SIconBtn
                  type="button"
                  title={isFavorite ? 'Remove ' + title + ' from favorites' : 'Add ' + title + ' to favorites'}
                  aria-label={isFavorite ? 'Remove ' + title + ' from favorites' : 'Add ' + title + ' to favorites'}
                  aria-pressed={isFavorite}
                  onClick={() => setFavorites(previous => toggleFavoriteSlug(previous, slug, gamesData))}
                >
                  <span aria-hidden="true">{isFavorite ? '★' : '☆'}</span>
                </SIconBtn>
              )}
              <SBackBtn as={Link} to="/" aria-label="Back to games">
                ← Games
              </SBackBtn>
            </SControls>
          </STopBar>
          {instructions && (
            <SInstructionDetails data-contrast-surface>
              <summary>How to play</summary>
              <p>{instructions}</p>
              <small>Press P to pause or resume while the game area is active.</small>
            </SInstructionDetails>
          )}
          <SContent>
            {/* Remount the game, not the shell or its saved settings. */}
            <Fragment key={round}>{children}</Fragment>
          </SContent>
        </SBackground>

        {modalOpen && (
          <SModalOverlay>
            <SModal
              data-contrast-surface
              ref={modalRef}
              role="dialog"
              aria-modal="true"
              aria-labelledby="game-shell-dialog-title"
              tabIndex={-1}
            >
              {gameOver ? (
                <>
                  <SModalEyebrow>ROUND COMPLETE</SModalEyebrow>
                  <SModalTitle id="game-shell-dialog-title">Game Over</SModalTitle>
                  {statusAnnouncement && (
                    <SModalStatus
                      data-contrast-text
                      id="game-shell-result-announcement"
                      role="status"
                      aria-live="polite"
                      aria-atomic="true"
                    >
                      {statusAnnouncement}
                    </SModalStatus>
                  )}
                  <SModalScore>{score}</SModalScore>
                  <SModalLabel>SCORE</SModalLabel>
                  {score >= best && score > 0 && <SNewBest>NEW BEST!</SNewBest>}
                  <SModalBest>Best: {best}</SModalBest>
                  {recentRuns.length > 0 && (
                    <SRunHistory aria-labelledby="game-shell-recent-runs">
                      <h3 id="game-shell-recent-runs">Recent runs</h3>
                      <RunList runs={recentRuns} />
                    </SRunHistory>
                  )}
                  <SModalActions data-contrast-controls>
                    <SModalBtn type="button" onClick={handleRestart}>
                      Play Again
                    </SModalBtn>
                    <SModalBtn as={Link} to="/" $secondary>
                      Games
                    </SModalBtn>
                  </SModalActions>
                </>
              ) : confirmExitOpen ? (
                <>
                  <SPausedTitle id="game-shell-dialog-title">Leave this game?</SPausedTitle>
                  <SPausedText>Your current game session may be lost.</SPausedText>
                  <SModalActions data-contrast-controls>
                    <SModalBtn type="button" $secondary onClick={() => {
                      pendingNavigationRef.current = null;
                      pendingHistoryDeltaRef.current = null;
                      setConfirmExitOpen(false);
                    }}>
                      Stay
                    </SModalBtn>
                    <SModalBtn type="button" onClick={confirmExit}>
                      Leave game
                    </SModalBtn>
                  </SModalActions>
                </>
              ) : confirmingReset ? (
                <>
                  <SPausedTitle id="game-shell-dialog-title">Reset best score?</SPausedTitle>
                  <SPausedText>This removes the saved best score for {title}. Your recent runs are kept.</SPausedText>
                  {historyView.error && <SPausedText role="alert">{historyView.error}</SPausedText>}
                  <SModalActions data-contrast-controls>
                    <SModalBtn type="button" $secondary onClick={() => setHistoryView((view) => ({ ...view, confirmingReset: false, error: "" }))}>
                      Keep best score
                    </SModalBtn>
                    <SModalBtn type="button" onClick={resetBest}>
                      Yes, reset it
                    </SModalBtn>
                  </SModalActions>
                </>
              ) : confirmingClear ? (
                <>
                  <SPausedTitle id="game-shell-dialog-title">Clear run history?</SPausedTitle>
                  <SPausedText>This removes the saved runs for {title}. Your best score is kept.</SPausedText>
                  <SModalActions data-contrast-controls>
                    <SModalBtn type="button" $secondary onClick={() => setHistoryView((view) => ({ ...view, confirming: false }))}>
                      Keep history
                    </SModalBtn>
                    <SModalBtn type="button" onClick={clearHistory}>
                      Yes, clear it
                    </SModalBtn>
                  </SModalActions>
                </>
              ) : historyOpen ? (
                <>
                  <SPausedTitle id="game-shell-dialog-title">Recent runs</SPausedTitle>
                  <SRunHistory>
                    {historyView.runs === null ? (
                      <SPausedText data-contrast-text role="alert">Run history is unavailable in this browser.</SPausedText>
                    ) : historyView.runs.length === 0 ? (
                      <SPausedText data-contrast-text role="status">No completed runs yet.</SPausedText>
                    ) : (
                      <RunList runs={historyView.runs} />
                    )}
                  </SRunHistory>
                  {historyView.error && <SPausedText role="alert">{historyView.error}</SPausedText>}
                  <SModalActions data-contrast-controls>
                    <SModalBtn type="button" onClick={() => setHistoryView(null)}>
                      Close
                    </SModalBtn>
                    {historyView.runs?.length > 0 && (
                      <>
                        <SModalBtn type="button" $secondary onClick={exportHistory}>
                          Export CSV
                        </SModalBtn>
                        <SModalBtn type="button" $secondary onClick={() => setHistoryView((view) => ({ ...view, confirming: true, confirmingReset: false, error: "" }))}>
                          Clear history
                        </SModalBtn>
                      </>
                    )}
                    {best > 0 && (
                      <SModalBtn type="button" $secondary onClick={() => setHistoryView((view) => ({ ...view, confirmingReset: true, confirming: false, error: "" }))}>
                        Reset best score
                      </SModalBtn>
                    )}
                  </SModalActions>
                </>
              ) : (
                <>
                  <SPausedTitle id="game-shell-dialog-title">Paused</SPausedTitle>
                  <SPausedText>Game is paused.</SPausedText>
                  <SModalBtn
                    ref={undefined}
                    type="button"
                    onClick={() => setPaused(false)}
                  >
                    Resume Game
                  </SModalBtn>
                </>
              )}
            </SModal>
          </SModalOverlay>
        )}
      </SShell>
    </GameShellContext.Provider>
  );
}

function RunList({ runs }) {
  return (
    <SRunList aria-label="Recent scores" tabIndex={runs.length > 3 ? 0 : undefined}>
      {runs.map(({ score, completedAt }, index) => (
        <li key={`${completedAt}-${index}`}>
          <strong>{score}</strong>
          <time dateTime={new Date(completedAt).toISOString()}>
            {RUN_DATE_FORMAT.format(completedAt)}
          </time>
        </li>
      ))}
    </SRunList>
  );
}

const SInstructionDetails = styled.details`
  max-width: 900px;
  margin: 12px auto 0;
  padding: 0 16px;
  color: ${theme.colors.textMuted};
  font-size: .82rem;
  summary { cursor: pointer; font-weight: 650; color: ${theme.colors.accent}; }
  p { margin-top: 8px; line-height: 1.55; }
  small { display: block; margin-top: 6px; opacity: .8; }
`;

const SShell = styled.main`
  display: flex;
  flex-direction: column;
  min-height: calc(100vh - 64px);

  &[data-high-contrast="true"] [data-contrast-surface] {
    background: #000 !important;
    color: #fff !important;
    border: 2px solid #fff !important;
    box-shadow: none !important;
  }

  &[data-high-contrast="true"] [data-contrast-surface] * { color: #fff !important; }

  &[data-high-contrast="true"] [data-contrast-controls] button,
  &[data-high-contrast="true"] [data-contrast-controls] a {
    background: #000 !important;
    color: #fff !important;
    border: 2px solid #ffeb3b !important;
    text-decoration: underline;
  }

  &[data-high-contrast="true"] [data-contrast-text] {
    background: #000 !important;
    color: #fff !important;
    border: 1px solid #fff;
    padding: 4px 6px;
  }

  &[data-high-contrast="true"] :focus-visible {
    outline: 3px solid #ffeb3b !important;
    outline-offset: 3px !important;
  }
`;

const SBackground = styled.div`
  flex: 1;
`;

const STopBar = styled.div`
  background: rgba(255, 255, 255, 0.94);
  border-bottom: 1px solid ${theme.colors.border};
  box-shadow: 0 2px 12px rgba(35, 42, 68, 0.04);
  padding: ${theme.space[3]}px ${theme.space[4]}px;
  display: flex;
  align-items: center;
  gap: ${theme.space[4]}px;
  flex-wrap: wrap;
  position: sticky;
  top: 64px;
  z-index: 50;
`;

const SGameTitle = styled.h1`
  font-family: ${theme.font.display};
  font-size: 1rem;
  font-weight: 700;
  color: ${theme.colors.text};
  margin-right: auto;
`;

const SMetaRow = styled.div`
  display: flex;
  gap: ${theme.space[4]}px;
  padding: 0 ${theme.space[3]}px;
`;

const SMetaItem = styled.div`
  display: flex;
  flex-direction: column;
  align-items: center;
  min-width: 48px;
`;

const SMetaLabel = styled.span`
  font-family: ${theme.font.mono};
  font-size: 0.58rem;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.08em;
`;

const SMetaValue = styled.span`
  font-family: ${theme.font.mono};
  font-size: 1rem;
  font-weight: 700;
  color: ${theme.colors.accent};
`;

const SControls = styled.div`
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  gap: ${theme.space[2]}px;
`;

const SIconBtn = styled.button`
  background: ${theme.colors.bg};
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  width: 36px;
  height: 36px;
  display: flex;
  align-items: center;
  justify-content: center;
  font-size: 0.85rem;
  cursor: pointer;
  transition: transform 150ms ease-out, border-color 150ms ease-out, color 150ms ease-out, background 150ms ease-out;

  &:hover:not(:disabled) {
    transform: translateY(-1px);
    border-color: ${theme.colors.accent};
    color: ${theme.colors.accent};
    background: ${theme.colors.surface};
    @media (prefers-reduced-motion: reduce) {
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const SVolume = styled.input`
  width: 84px;
  height: 36px;
  accent-color: ${theme.colors.accent};
  cursor: pointer;

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }

  &:disabled {
    opacity: 0.4;
    cursor: not-allowed;
  }
`;

const SAudioNote = styled.span`
  font-family: ${theme.font.mono};
  font-size: 0.72rem;
  color: ${theme.colors.textMuted};
`;

const SBackBtn = styled.button`
  background: ${theme.colors.bg};
  border: 1px solid ${theme.colors.border};
  color: ${theme.colors.textMuted};
  border-radius: ${theme.radius.sm};
  padding: 0 ${theme.space[3]}px;
  height: 36px;
  font-family: ${theme.font.mono};
  font-size: 0.68rem;
  font-weight: 600;
  display: flex;
  align-items: center;
  gap: ${theme.space[1]}px;
  transition: border-color 150ms ease-out, color 150ms ease-out, background 150ms ease-out;
  text-decoration: none;

  &:hover {
    border-color: ${theme.colors.accent};
    color: ${theme.colors.accent};
    background: ${theme.colors.surface};
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;

const SContent = styled.div`
  flex: 1;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  padding: clamp(16px, 3vw, 40px);
`;

const SModalOverlay = styled.div`
  position: fixed;
  inset: 0;
  background: rgba(28, 32, 49, 0.48);
  backdrop-filter: blur(5px);
  display: flex;
  align-items: center;
  justify-content: center;
  padding: ${theme.space[4]}px;
  z-index: ${MODAL_OVERLAY_Z};
`;

const SModal = styled.div`
  background: ${theme.colors.surface};
  border: 1px solid ${theme.colors.border};
  border-radius: ${theme.radius.lg};
  padding: ${theme.space[6]}px;
  min-width: min(340px, 100%);
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: ${theme.space[2]}px;
  box-shadow: ${theme.shadows.floating};

  &:focus {
    outline: none;
  }
`;

const SModalEyebrow = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.62rem;
  font-weight: 600;
  color: ${theme.colors.accent};
  letter-spacing: 0.14em;
`;

const SModalTitle = styled.h2`
  font-family: ${theme.font.display};
  font-size: 1.6rem;
  color: ${theme.colors.text};
`;

const SModalStatus = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.82rem;
  font-weight: 600;
  color: ${theme.colors.accent};
  text-align: center;
`;

const SModalScore = styled.div`
  font-family: ${theme.font.mono};
  font-size: 3.4rem;
  font-weight: 700;
  color: ${theme.colors.accent};
  line-height: 1;
  margin-top: ${theme.space[2]}px;
`;

const SModalLabel = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.62rem;
  color: ${theme.colors.textMuted};
  letter-spacing: 0.1em;
`;

const SNewBest = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.7rem;
  font-weight: 700;
  color: ${theme.colors.success};
  letter-spacing: 0.1em;
`;

const SModalBest = styled.div`
  font-family: ${theme.font.mono};
  font-size: 0.78rem;
  color: ${theme.colors.textMuted};
`;

const SRunHistory = styled.section`
  width: 100%;
  margin-top: ${theme.space[2]}px;
  color: ${theme.colors.textMuted};
  font-size: 0.78rem;

  h3 {
    margin: 0 0 ${theme.space[1]}px;
    font-size: inherit;
    color: ${theme.colors.text};
  }
`;

const SRunList = styled.ol`
  list-style: none;
  margin: 0;
  padding: 0 ${theme.space[1]}px;
  max-height: 5.4rem;
  overflow-y: auto;

  li {
    display: flex;
    justify-content: space-between;
    align-items: baseline;
    gap: ${theme.space[2]}px;
    padding-block: ${theme.space[1]}px;
    border-bottom: 1px solid ${theme.colors.border};
  }

  strong {
    color: ${theme.colors.text};
  }

  time {
    text-align: end;
  }
`;

const SModalActions = styled.div`
  display: flex;
  flex-wrap: wrap;
  justify-content: center;
  gap: ${theme.space[2]}px;
  margin-top: ${theme.space[3]}px;
`;

const SModalBtn = styled.button`
  background: ${(props) =>
    props.$secondary ? theme.colors.bg : theme.colors.accent};
  border: 1px solid
    ${(props) => (props.$secondary ? theme.colors.border : theme.colors.accent)};
  color: ${(props) =>
    props.$secondary ? theme.colors.textMuted : "#fff"};
  border-radius: ${theme.radius.sm};
  padding: ${theme.space[2]}px ${theme.space[4]}px;
  font-family: ${theme.font.mono};
  font-size: 0.72rem;
  font-weight: 600;
  cursor: pointer;
  text-decoration: none;
  display: inline-flex;
  align-items: center;
  transition: transform 150ms ease-out, background 150ms ease-out;

  &:hover {
    transform: translateY(-1px);
    background: ${(props) =>
      props.$secondary ? theme.colors.surfaceAlt : "#5749c2"};
    @media (prefers-reduced-motion: reduce) {
      transform: none;
    }
  }

  &:focus-visible {
    outline: 2px solid ${theme.colors.accent};
    outline-offset: 2px;
  }
`;

const SPausedTitle = styled.h2`
  font-family: ${theme.font.display};
  font-size: 1.5rem;
  font-weight: 700;
  color: ${theme.colors.text};
`;

const SPausedText = styled.p`
  margin-top: ${theme.space[1]}px;
  font-size: 0.8rem;
  color: ${theme.colors.textMuted};
`;
import { Suspense, lazy, createContext, useMemo, useEffect, useRef } from "react";
import { HashRouter, Routes, Route, useLocation } from "react-router-dom";
import styled, { ThemeProvider } from "styled-components";
import { lightTheme, darkTheme, theme } from "./styles/theme";
import GlobalStyle from "./styles/GlobalStyle";
import Navbar from "./components/Navbar/Navbar";
import HomePage from "./components/HomePage/HomePage";
import GameShell from "./components/GameShell/GameShell";
import GameErrorBoundary from "./components/GameShell/GameErrorBoundary";
import { gamesData } from "./data/gamesData";
import { useLocalStorage } from "./hooks/useLocalStorage";
import { getScrollBehavior } from "./utils/motion";

export const ThemeModeContext = createContext(null);

const GameComponents = {
  "tic-tac-toe": lazy(() => import("./games/TicTacToe")),
  "rock-paper-scissors": lazy(() => import("./games/RockPaperScissors")),
  snake: lazy(() => import("./games/Snake")),
  "memory-game": lazy(() => import("./games/MemoryGame")),
  "whack-a-mole": lazy(() => import("./games/WhackAMole")),
  pong: lazy(() => import("./games/Pong")),
  "flappy-bird": lazy(() => import("./games/FlappyBird")),
  2048: lazy(() => import("./games/Game2048")),
  breakout: lazy(() => import("./games/Breakout")),
  "simon-says": lazy(() => import("./games/SimonSays")),
  hangman: lazy(() => import("./games/Hangman")),
  "quiz-game": lazy(() => import("./games/QuizGame")),
  "platform-jumper": lazy(() => import("./games/PlatformJumper")),
  "catch-falling": lazy(() => import("./games/CatchFalling")),
  "maze-game": lazy(() => import("./games/MazeGame")),
  "space-invaders": lazy(() => import("./games/SpaceInvaders")),
  tetris: lazy(() => import("./games/Tetris")),
  "guess-number": lazy(() => import("./games/GuessNumber")),
  "balloon-pop": lazy(() => import("./games/BalloonPop")),
  "color-match": lazy(() => import("./games/ColorMatch")),
  "sliding-puzzle": lazy(() => import("./games/SlidingPuzzle")),
  "reaction-test": lazy(() => import("./games/ReactionTest")),
  "word-search": lazy(() => import("./games/WordSearch")),
  sudoku: lazy(() => import("./games/Sudoku")),
  connect4: lazy(() => import("./games/Connect4")),
  "lights-out": lazy(() => import("./games/LightsOut")),
  "typing-speed": lazy(() => import("./games/TypingSpeed")),
  asteroids: lazy(() => import("./games/Asteroids")),
  "racing-game": lazy(() => import("./games/RacingGame")),
  match3: lazy(() => import("./games/Match3")),
  "rps-lizard-spock": lazy(() => import("./games/RPSLizardSpock")),
  "number-memory": lazy(() => import("./games/NumberMemory")),
  pinball: lazy(() => import("./games/Pinball")),
  "spelling-bee": lazy(() => import("./games/SpellingBee")),
  "shape-shooter": lazy(() => import("./games/ShapeShooter")),
  "word-scramble": lazy(() => import("./games/WordScramble")),
  "virtual-pet": lazy(() => import("./games/VirtualPet")),
  frogger: lazy(() => import("./games/Frogger")),
  helicopter: lazy(() => import("./games/Helicopter")),
  bingo: lazy(() => import("./games/Bingo")),
  "wheel-of-fortune": lazy(() => import("./games/WheelOfFortune")),
  "trivia-quiz": lazy(() => import("./games/TriviaQuiz")),
  minesweeper: lazy(() => import("./games/Minesweeper")),
  nonogram: lazy(() => import("./games/Nonogram")),
  checkers: lazy(() => import("./games/Checkers")),
  "card-war": lazy(() => import("./games/CardWar")),
  "infinite-runner": lazy(() => import("./games/InfiniteRunner")),
  "bouncing-ball": lazy(() => import("./games/BouncingBall")),
  "catch-butterfly": lazy(() => import("./games/CatchButterfly")),
  "number-sequence": lazy(() => import("./games/NumberSequence")),
  "word-search-adv": lazy(() => import("./games/WordSearchAdv")),
  "simon-color": lazy(() => import("./games/SimonColor")),
  blackjack: lazy(() => import("./games/Blackjack")),
  "math-challenge": lazy(() => import("./games/MathChallenge")),
  wordle: lazy(() => import("./games/Wordle")),
  "dino-run": lazy(() => import("./games/DinoRun")),
};

export function GameRoute({ game }) {
  const Component = GameComponents[game.slug];
  const [recentGames, setRecentGames] = useLocalStorage("gv_recent_games", []);
  useEffect(() => {
    setRecentGames(previous => [
      { slug: game.slug, playedAt: Date.now() },
      ...(Array.isArray(previous) ? previous.filter(item => item && item.slug !== game.slug) : [])
    ].slice(0, 8));
  }, [game.slug, setRecentGames]);
  if (!Component) return <UnknownGameRoute />;
  return (
    <GameErrorBoundary key={game.slug} gameTitle={game.title}>
      <GameShell title={game.title} slug={game.slug} instructions={game.instructions}>
        <Suspense fallback={<SuspenseFallback />}>
          <Component />
        </Suspense>
      </GameShell>
    </GameErrorBoundary>
  );
}

function UnknownGameRoute() {
  return (
    <main id="main-content" tabIndex={-1} style={{ maxWidth: 640, margin: "4rem auto", padding: "1.5rem", textAlign: "center" }}>
      <h1 data-route-heading tabIndex={-1}>Game not found</h1>
      <p style={{ margin: "1rem 0" }}>This game is not in the current catalog.</p>
      <a href="#/" style={{ color: "#6558d3", textDecoration: "underline" }}>Back to game catalog</a>
    </main>
  );
}


function SuspenseFallback() {
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        height: 300,
      }}
    >
      <span
        style={{
          fontFamily: "JetBrains Mono, monospace",
          color: "#6b6b8a",
          fontSize: "0.875rem",
        }}
      >
        Loading...
      </span>
    </div>
  );
}

const SkipLink = styled.a`
  position: fixed;
  top: -48px;
  left: 16px;
  z-index: 200;
  padding: 10px 16px;
  border-radius: 8px;
  background: ${theme.colors.accent};
  color: #fff;
  font-family: ${theme.font.mono};
  font-size: 0.78rem;
  font-weight: 600;
  text-decoration: none;

  &:focus,
  &:focus-visible {
    top: 12px;
    outline: 2px solid #fff;
    outline-offset: 2px;
  }
`;

function handleSkipToMain(event) {
  event.preventDefault();
  const target = document.getElementById("main-content");
  if (!target) return;

  target.scrollIntoView({
    behavior: getScrollBehavior(),
    block: "start",
  });
  target.focus({ preventScroll: true });
}

function RouteFocusManager() {
  const { pathname } = useLocation();
  const previousPathRef = useRef(pathname);

  useEffect(() => {
    if (previousPathRef.current === pathname) return;
    previousPathRef.current = pathname;
    if (typeof document === "undefined") return;
    const target = document.querySelector("[data-route-heading]")
      || document.getElementById("main-content");
    target?.focus?.({ preventScroll: true });
  }, [pathname]);

  return null;
}

export default function App() {
  // Forced to false for now as per user request to keep theme bright
  const [isDark, setIsDark] = useLocalStorage("gv_theme_dark", false);
  const forcedIsDark = false;
  const activeTheme = useMemo(
    () => (forcedIsDark ? darkTheme : lightTheme),
    [forcedIsDark],
  );

  return (
    <ThemeModeContext.Provider value={{ isDark, setIsDark }}>
      <ThemeProvider theme={activeTheme}>
        <GlobalStyle />
        <HashRouter>
          <RouteFocusManager />
          <SkipLink id="skip-to-main" href="#main-content" onClick={handleSkipToMain}>Skip to main content</SkipLink>
          <Navbar />
          <Routes>
            <Route path="/" element={<HomePage />} />
            {gamesData.map((game) => (
              <Route
                key={game.slug}
                path={`/game/${game.slug}`}
                element={<GameRoute game={game} />}
              />
            ))}
            <Route path="/game/:slug" element={<UnknownGameRoute />} />
          </Routes>
        </HashRouter>
      </ThemeProvider>
    </ThemeModeContext.Provider>
  );
}

import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = path => readFile(new URL(path, import.meta.url), "utf8");

test("game routes isolate render failures and provide retry and catalog recovery", async () => {
  const app = await read("../src/App.jsx");
  const boundary = await read("../src/components/GameShell/GameErrorBoundary.jsx");
  assert.match(app, /<GameErrorBoundary key=\{game\.slug\} gameTitle=\{game\.title\}>\s*<GameShell\b/);
  assert.match(boundary, /getDerivedStateFromError/);
  assert.match(boundary, /onRetry/);
  assert.match(boundary, /Back to games/);
  assert.match(boundary, /componentDidCatch/);
});

test("global sound preference persists and is applied by the shared sound hook", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  const sound = await read("../src/hooks/useSound.js");
  assert.match(shell, /useLocalStorage\("gv_sound_enabled", true\)/);
  assert.match(shell, /aria-pressed=\{!soundEnabled\}/);
  assert.match(sound, /shellSoundEnabled/);
  assert.match(sound, /if \(!isEnabled\) return/);
});

test("focus-loss pause is configurable, persists, and resumes only an automatic pause", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  assert.match(shell, /useLocalStorage\("gv_pause_on_focus_loss", true\)/);
  assert.match(shell, /aria-label="Pause game when tab is hidden"/);
  assert.match(shell, /if \(!pauseOnFocusLoss\) return undefined/);
  assert.match(shell, /document\.addEventListener\("visibilitychange", handleVisibilityChange\)/);
  assert.match(shell, /if \(!paused && !gameOver\)/);
  assert.match(shell, /autoPausedRef\.current = true/);
  assert.match(shell, /if \(autoPausedRef\.current\)/);
  assert.match(shell, /removeEventListener\("visibilitychange", handleVisibilityChange\)/);
});

test("leaving an active game is confirmed and the dialog supports Escape", async () => {
  const shell = await read("../src/components/GameShell/GameShell.jsx");
  assert.match(shell, /Leave this game\?/);
  assert.match(shell, /pendingNavigationRef/);
  assert.match(shell, /event\.key === "Escape"/);
  assert.match(shell, /Stay/);
  assert.match(shell, /Leave game/);
  assert.match(shell, /event\.stopPropagation\(\)/);
});

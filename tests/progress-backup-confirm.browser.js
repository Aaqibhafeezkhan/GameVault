import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

const backup = {
  schema: "gamevault.progress",
  version: 1,
  progress: {
    favorites: ["tetris"],
    recentGames: [{ slug: "tetris", playedAt: 200 }],
    bestScores: { Tetris: 88 },
    runHistory: { Tetris: [{ score: 88, completedAt: 200 }] },
  },
  preferences: {
    soundEnabled: false,
    pauseOnFocusLoss: false,
    highContrast: true,
    masterVolume: 45,
  },
};

async function openGameVault(t) {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript(() => {
    window.localStorage.setItem("gv_favorite_games", JSON.stringify(["snake"]));
    window.localStorage.setItem("gv_recent_games", JSON.stringify([{ slug: "snake", playedAt: 100 }]));
    window.localStorage.setItem("gv_best_Snake", "42");
    window.localStorage.setItem("gv_sound_enabled", "true");
    window.localStorage.setItem("gv_pause_on_focus_loss", "true");
    window.localStorage.setItem("keep_this_key", "unchanged");
  });
  await page.goto(server.resolvedUrls.local[0]);
  await page.getByRole("heading", { name: "Progress backup" }).waitFor();
  return page;
}

async function chooseBackup(page, contents) {
  await page.locator('input[aria-label="Import GameVault progress backup"]').setInputFiles({
    name: "gamevault-progress.json",
    mimeType: "application/json",
    buffer: Buffer.from(contents),
  });
}

async function readSavedProgress(page) {
  return page.evaluate(() => ({
    favorites: localStorage.getItem("gv_favorite_games"),
    recent: localStorage.getItem("gv_recent_games"),
    bestSnake: localStorage.getItem("gv_best_Snake"),
    sound: localStorage.getItem("gv_sound_enabled"),
    keep: localStorage.getItem("keep_this_key"),
  }));
}

test("valid backup asks for confirmation and Cancel leaves local progress untouched", async t => {
  const page = await openGameVault(t);
  const before = await readSavedProgress(page);
  await chooseBackup(page, JSON.stringify(backup));
  const dialog = page.getByRole("alertdialog", { name: "Replace saved progress?" });
  await dialog.waitFor();
  assert.deepEqual(await readSavedProgress(page), before);
  assert.equal(await page.getByRole("button", { name: "Confirm restore" }).evaluate(el => el === document.activeElement), true);
  await page.getByRole("button", { name: "Cancel" }).click();
  await dialog.waitFor({ state: "detached" });
  assert.deepEqual(await readSavedProgress(page), before);
  const backupSection = page.locator('section[aria-labelledby="progress-backup-heading"]');
  assert.equal(await backupSection.getByRole("status").textContent(), "Import cancelled. Your saved progress was not changed.");
});

test("valid backup only replaces local progress after Confirm restore", async t => {
  const page = await openGameVault(t);
  await chooseBackup(page, JSON.stringify(backup));
  await page.getByRole("alertdialog", { name: "Replace saved progress?" }).waitFor();
  assert.equal(await page.evaluate(() => localStorage.getItem("gv_favorite_games")), JSON.stringify(["snake"]));
  await page.getByRole("button", { name: "Confirm restore" }).click();
  await page.waitForFunction(() => localStorage.getItem("gv_favorite_games") === JSON.stringify(["tetris"]));
  assert.equal(await page.evaluate(() => localStorage.getItem("gv_recent_games")), JSON.stringify([{ slug: "tetris", playedAt: 200 }]));
  assert.equal(await page.evaluate(() => localStorage.getItem("gv_best_Tetris")), "88");
  assert.equal(await page.evaluate(() => localStorage.getItem("gv_sound_enabled")), "false");
  assert.equal(await page.evaluate(() => localStorage.getItem("keep_this_key")), "unchanged");
});

test("invalid backup never opens confirmation or changes existing progress", async t => {
  const page = await openGameVault(t);
  const before = await readSavedProgress(page);
  await chooseBackup(page, JSON.stringify({ ...backup, version: 99 }));
  await page.getByRole("alert").waitFor();
  assert.equal(await page.getByRole("alertdialog").count(), 0);
  assert.deepEqual(await readSavedProgress(page), before);
  assert.equal(await page.getByRole("alert").textContent(), "This backup format or version is not supported.");
});

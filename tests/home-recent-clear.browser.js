import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("clearing recently played removes only gv_recent_games via keyboard", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());

  await page.addInitScript(() => {
    window.localStorage.setItem("gv_recent_games", JSON.stringify([{ slug: "wordle" }, { slug: "chess" }]));
    window.localStorage.setItem("gv_favorite_games", JSON.stringify(["wordle"]));
    window.localStorage.setItem("gv_best_wordle", "42");
    window.localStorage.setItem("unrelated_storage_key", "keep-me");
  });

  await page.goto(server.resolvedUrls.local[0]);

  const recentSection = page.getByRole("region", { name: "Continue playing" });
  await recentSection.waitFor();

  const clearBtn = page.getByRole("button", { name: "Clear recently played games" });
  await clearBtn.focus();
  await page.keyboard.press("Enter");

  // The shelf stays as an empty state after clearing.
  await recentSection.getByText("Games you play will appear here, so you can jump back in.").waitFor();

  const storageState = await page.evaluate(() => ({
    recent: window.localStorage.getItem("gv_recent_games"),
    favorites: window.localStorage.getItem("gv_favorite_games"),
    best: window.localStorage.getItem("gv_best_wordle"),
    unrelated: window.localStorage.getItem("unrelated_storage_key"),
  }));

  assert.equal(storageState.recent, "[]");
  assert.equal(storageState.favorites, JSON.stringify(["wordle"]));
  assert.equal(storageState.best, "42");
  assert.equal(storageState.unrelated, "keep-me");
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

async function openCatalog(t, recentEntries) {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch(
    process.env.BROWSER_EXECUTABLE_PATH
      ? { executablePath: process.env.BROWSER_EXECUTABLE_PATH }
      : { channel: process.env.BROWSER_CHANNEL || "chrome" },
  );
  t.after(() => browser.close());
  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript((entries) => {
    window.localStorage.setItem("gv_recent_games", JSON.stringify(entries));
    window.localStorage.setItem("gv_favorite_games", JSON.stringify(["snake", "tetris", "wordle"]));
  }, recentEntries);
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator("#game-recent-activity").waitFor();
  return page;
}

const cardSlugs = (page) => page.getByRole("link", { name: /^Play / })
  .evaluateAll((items) => items.map((item) => item.getAttribute("href").split("/").pop()).sort());
const waitForRecentParam = (page, value) => page.waitForFunction(
  (expected) => new URLSearchParams(location.hash.split("?")[1] || "").get("recent") === expected,
  value,
);

test("recent activity filters real cards, composes with other controls, and restores browser history", async (t) => {
  const page = await openCatalog(t, [
    { slug: "snake" },
    { slug: "wordle" },
    { slug: "tetris" },
    { slug: "snake" },
    { slug: "stale-game" },
    null,
    { slug: 42 },
  ]);
  const cards = page.getByRole("link", { name: /^Play / });
  const allSlugs = await cardSlugs(page);
  assert.ok(allSlugs.length > 3);

  const recentSection = page.getByRole("region", { name: "Recently played games" });
  assert.deepEqual(
    await recentSection.getByRole("link").evaluateAll((items) => items.map((item) => item.getAttribute("href").split("/").pop()).sort()),
    ["snake", "tetris", "wordle"],
  );

  const recentFilter = page.locator("#game-recent-activity");
  await recentFilter.selectOption("in-recent");
  await waitForRecentParam(page, "in-recent");
  assert.deepEqual(await cardSlugs(page), ["snake", "tetris", "wordle"]);

  await recentFilter.selectOption("not-in-recent");
  await waitForRecentParam(page, "not-in-recent");
  const notRecent = await cardSlugs(page);
  assert.equal(notRecent.length, allSlugs.length - 3);
  assert.equal(notRecent.some((slug) => ["snake", "tetris", "wordle"].includes(slug)), false);

  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#game-recent-activity")?.value === "in-recent");
  assert.deepEqual(await cardSlugs(page), ["snake", "tetris", "wordle"]);
  await page.goForward();
  await page.waitForFunction(() => document.querySelector("#game-recent-activity")?.value === "not-in-recent");
  assert.equal((await cardSlugs(page)).length, allSlugs.length - 3);

  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#game-recent-activity")?.value === "in-recent");
  await page.getByRole("button", { name: "Arcade", exact: true }).click();
  await page.locator("#game-difficulty").selectOption("Medium");
  assert.deepEqual(await cardSlugs(page), ["snake", "tetris"]);
  await page.getByRole("button", { name: "Favorites", exact: true }).click();
  assert.deepEqual(await cardSlugs(page), ["snake", "tetris"]);
  await page.getByRole("textbox", { name: "Search games" }).fill("tetris");
  assert.deepEqual(await cardSlugs(page), ["tetris"]);

  await page.getByRole("button", { name: "Reset filters" }).click();
  assert.equal(await recentFilter.inputValue(), "all");
  assert.equal(await page.locator("#game-sort").inputValue(), "default");
  assert.deepEqual(await cardSlugs(page), allSlugs);
});

test("empty or stale recent storage produces empty in-recent results and all not-in-recent results", async (t) => {
  const page = await openCatalog(t, [{ slug: "removed-game" }, null, { slug: 42 }]);
  const cards = page.getByRole("link", { name: /^Play / });
  const total = await cards.count();
  await page.locator("#game-recent-activity").selectOption("in-recent");
  await waitForRecentParam(page, "in-recent");
  assert.equal(await cards.count(), 0);
  assert.equal(await page.getByText("No games match these filters.").count(), 1);

  await page.locator("#game-recent-activity").selectOption("not-in-recent");
  await waitForRecentParam(page, "not-in-recent");
  assert.equal(await cards.count(), total);
});

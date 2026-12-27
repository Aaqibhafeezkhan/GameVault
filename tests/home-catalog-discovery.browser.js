import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("catalog keyboard shortcuts focus and clear search without hijacking text entry", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(server.resolvedUrls.local[0]);

  const search = page.getByRole("textbox", { name: "Search games" });
  // The page can finish loading before the catalog is on screen.
  await search.waitFor();
  await page.keyboard.press("/");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  assert.equal(await search.getAttribute("aria-keyshortcuts"), "/");

  const puzzleFilter = page.getByRole("group", { name: "Category filters" }).getByRole("button", { name: "Puzzle", exact: true });
  await puzzleFilter.click();
  await page.locator("#game-sort").selectOption("recently-played");
  await search.fill("2048");
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);
  assert.equal(await puzzleFilter.getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#game-sort").inputValue(), "recently-played");

  await search.fill("/");
  assert.equal(await search.inputValue(), "/", "typing a slash in the focused search field inserts text");

  await search.fill("tetris");
  const clear = page.getByRole("button", { name: "Clear search" });
  await clear.click();
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);

  await search.fill("snake");
  await page.getByRole("button", { name: "Clear search" }).focus();
  await page.keyboard.press("Escape");
  assert.equal(await search.inputValue(), "");
  assert.equal(await search.evaluate((element) => element === document.activeElement), true);

  await page.evaluate(() => {
    const field = document.createElement("textarea");
    field.setAttribute("aria-label", "Other editable field");
    document.body.append(field);
    field.focus();
  });
  await page.keyboard.press("/");
  assert.equal(await page.locator('textarea[aria-label="Other editable field"]').evaluate(
    (element) => element === document.activeElement,
  ), true);
});

test("recently played sort respects the current category filter", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript(() => {
    window.localStorage.setItem("gv_recent_games", JSON.stringify([
      { slug: "snake" },
      { slug: "wordle" },
      { slug: "tetris" },
    ]));
  });
  await page.goto(server.resolvedUrls.local[0]);

  await page.locator("#game-sort").selectOption("recently-played");
  let cards = page.getByRole("link", { name: /^Play / });
  assert.deepEqual(
    await cards.evaluateAll((items) => items.slice(0, 3).map((item) => item.getAttribute("aria-label"))),
    ["Play Snake", "Play Wordle Clone", "Play Tetris"],
  );

  await page.getByRole("group", { name: "Category filters" }).getByRole("button", { name: "Arcade", exact: true }).click();
  cards = page.getByRole("link", { name: /^Play / });
  assert.deepEqual(
    await cards.evaluateAll((items) => items.slice(0, 2).map((item) => item.getAttribute("aria-label"))),
    ["Play Snake", "Play Tetris"],
  );
});


test("recent sorting composes with Favorites, search, result counts, and reset", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.addInitScript(() => {
    window.localStorage.setItem("gv_recent_games", JSON.stringify([
      { slug: "wordle", playedAt: 30 },
      { slug: "tetris", playedAt: 20 },
    ]));
    window.localStorage.setItem("gv_favorite_games", JSON.stringify(["wordle", "tetris", "snake"]));
  });
  await page.goto(server.resolvedUrls.local[0]);

  const categories = page.getByRole("group", { name: "Category filters" });
  await categories.getByRole("button", { name: "Favorites", exact: true }).click();
  await page.locator("#game-sort").selectOption("recently-played");
  const cards = page.getByRole("link", { name: /^Play / });
  assert.deepEqual(
    await cards.evaluateAll((items) => items.map((item) => item.getAttribute("aria-label"))),
    ["Play Wordle Clone", "Play Tetris", "Play Snake"],
  );
  assert.equal(await page.getByRole("status").first().textContent(), "3 games");

  const search = page.getByRole("textbox", { name: "Search games" });
  await search.fill("tetris");
  assert.deepEqual(
    await cards.evaluateAll((items) => items.map((item) => item.getAttribute("aria-label"))),
    ["Play Tetris"],
  );
  await page.keyboard.press("Escape");
  assert.deepEqual(
    await cards.evaluateAll((items) => items.map((item) => item.getAttribute("aria-label"))),
    ["Play Wordle Clone", "Play Tetris", "Play Snake"],
  );
  assert.equal(await categories.getByRole("button", { name: "Favorites", exact: true }).getAttribute("aria-pressed"), "true");
  assert.equal(await page.locator("#game-sort").inputValue(), "recently-played");

  await page.getByRole("button", { name: "Reset filters" }).click();
  assert.equal(await page.locator("#game-sort").inputValue(), "default");
  assert.equal(await categories.getByRole("button", { name: "All", exact: true }).getAttribute("aria-pressed"), "true");
});

test("difficulty filter keeps the other controls and is cleared by reset", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(server.resolvedUrls.local[0]);

  const difficulty = page.getByLabel("Difficulty", { exact: true });
  const cards = page.getByRole("link", { name: /^Play / });
  const total = await cards.count();
  await page.locator("#game-sort").selectOption("title");
  await page.getByRole("button", { name: "Puzzle", exact: true }).click();
  await difficulty.selectOption("Hard");
  const levels = await cards.evaluateAll((items) => items.map((item) => item.querySelector("h2 + span").textContent));
  assert.ok(levels.length > 0 && levels.every((level) => level === "Hard"));
  assert.equal(await page.locator("#game-sort").inputValue(), "title");

  await page.getByRole("textbox", { name: "Search games" }).fill("no such game");
  await page.getByRole("button", { name: "Clear filters" }).click();
  assert.equal(await difficulty.inputValue(), "All");
  assert.equal(await cards.count(), total);

  await difficulty.selectOption("Easy");
  await page.getByRole("button", { name: "Reset filters" }).click();
  assert.equal(await difficulty.inputValue(), "All");
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("catalog result count is announced as a polite status when filters change", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());

  await page.goto(server.resolvedUrls.local[0]);

  // Exactly one live region: the concise count, not the grid or the cards.
  const status = page.getByRole("status");
  assert.equal(await status.count(), 1);
  assert.equal(await status.getAttribute("aria-live"), "polite");
  assert.equal(await status.getAttribute("aria-atomic"), "true");
  assert.equal(await page.locator('[aria-live]:not([role="status"])').count(), 0);
  assert.match(await status.textContent(), /^\d+ games$/);

  const search = page.getByRole("textbox", { name: "Search games" });

  // Search narrows the count; focus stays in the search field.
  await search.fill("Sudoku");
  await page.waitForFunction(() => /^1 game$/.test(document.querySelector('[role="status"]').textContent));
  assert.equal(await page.evaluate(() => document.activeElement?.getAttribute("aria-label")), "Search games");

  // Empty state: zero uses the plural form.
  await search.fill("zzzz no such game");
  await page.waitForFunction(() => document.querySelector('[role="status"]').textContent === "0 games");
  await page.getByText("No games match these filters.").waitFor();

  // Category change updates the same status without moving focus.
  await search.fill("");
  const cardFilter = page.getByRole("group", { name: "Category filters" }).getByRole("button", { name: "Card", exact: true });
  await cardFilter.click();
  await page.waitForFunction(() => /^\d+ games?$/.test(document.querySelector('[role="status"]').textContent));
  const cardCount = await status.textContent();
  const visibleCards = await page.getByRole("link", { name: /^Play / }).count();
  assert.equal(cardCount, `${visibleCards} game${visibleCards === 1 ? "" : "s"}`);
  assert.equal(await page.evaluate(() => document.activeElement?.textContent?.trim()), "Card");
});

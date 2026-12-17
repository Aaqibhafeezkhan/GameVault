import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Bingo only lets players toggle drawn numbers with the keyboard or pointer", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "#/game/bingo");
  await page.getByRole("button", { name: "Start Game", exact: true }).click();

  const free = page.getByRole("button", { name: "FREE", exact: true });
  assert.equal(await free.count(), 1);
  assert.ok(await free.isDisabled());
  assert.equal(await free.getAttribute("aria-pressed"), "true");
  const numbers = page.getByRole("button", { name: /^\d+$/, pressed: false });
  assert.equal(await numbers.count(), 24);
  assert.equal(await numbers.and(page.locator(":enabled")).count(), 0);

  // The first draw on the card gives us one enabled cell, regardless of the shuffle.
  const draw = page.getByRole("button", { name: "Draw Number" });
  const cell = page.getByRole("button", { name: /^\d+$/, disabled: false });
  for (let i = 0; i < 75 && !(await cell.count()); i++) await draw.click();
  assert.equal(await cell.count(), 1);
  await draw.focus();
  await page.keyboard.press("Shift+Tab");
  assert.ok(await cell.evaluate((el) => el === document.activeElement));
  await page.keyboard.press("Enter");
  assert.equal(await cell.getAttribute("aria-pressed"), "true");
  await page.keyboard.press("Space");
  assert.equal(await cell.getAttribute("aria-pressed"), "false");
  await cell.click();
  assert.equal(await cell.getAttribute("aria-pressed"), "true");
});

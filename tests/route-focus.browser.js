import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("route changes focus the destination heading, including browser Back and Forward", async (t) => {
  const server = await createServer({
    logLevel: "silent",
    server: { host: "127.0.0.1", port: 0 },
  });
  t.after(() => server.close());
  await server.listen();

  const browser = await chromium.launch({
    channel: process.env.BROWSER_CHANNEL || "chrome",
  });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());
  await page.goto(server.resolvedUrls.local[0] + "#/");
  await page.locator("[data-route-heading]").waitFor();

  await page.locator("#game-search").focus();
  await page.locator("#game-search").fill("tic");
  assert.equal(await page.evaluate(() => document.activeElement?.id), "game-search");
  await page.locator("#game-search").fill("");

  const assertHeadingFocused = async () => {
    await page.locator("[data-route-heading]").waitFor();
    await page.waitForFunction(() => {
      const heading = document.querySelector("[data-route-heading]");
      return heading && document.activeElement === heading;
    });
    assert.equal(await page.locator("[data-route-heading]").getAttribute("tabindex"), "-1");
  };

  await page.locator('a[href="#/game/tic-tac-toe"]').first().click();
  await assertHeadingFocused();
  const gameHeading = await page.locator("[data-route-heading]").textContent();
  assert.equal(await page.evaluate(() => document.activeElement?.textContent), gameHeading);

  await page.getByRole("link", { name: "Games", exact: true }).click();
  await assertHeadingFocused();
  assert.equal(await page.locator("[data-route-heading]").textContent(), "Pick a game. Make it count.");

  await page.goBack();
  await assertHeadingFocused();
  assert.equal(await page.locator("[data-route-heading]").textContent(), gameHeading);

  await page.goForward();
  await assertHeadingFocused();
  assert.equal(await page.locator("[data-route-heading]").textContent(), "Pick a game. Make it count.");
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("skip link focuses the main landmark without changing the active route", async (t) => {
  const server = await createServer({
    base: "/",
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

  const routes = [
    "#/",
    "#/game/tic-tac-toe",
    "#/game/not-a-real-game",
  ];

  for (const route of routes) {
    await page.goto(server.resolvedUrls.local[0] + route);
    await page.keyboard.press("Tab");

    assert.equal(
      await page.evaluate(() => document.activeElement?.id),
      "skip-to-main",
      `skip link should be the first keyboard target on ${route}`,
    );
    assert.equal(
      await page.locator("#skip-to-main").evaluate((element) => getComputedStyle(element).top),
      "12px",
    );

    await page.keyboard.press("Enter");
    await page.locator("#main-content").waitFor();

    assert.deepEqual(
      await page.evaluate(() => ({
        id: document.activeElement?.id,
        tagName: document.activeElement?.tagName,
      })),
      { id: "main-content", tagName: "MAIN" },
      `skip link should focus the main landmark on ${route}`,
    );
    assert.equal(
      await page.evaluate(() => window.location.hash),
      route,
      `skip link should preserve the HashRouter route ${route}`,
    );
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("the favorite button does not cover a card's difficulty badge", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0]);
  await page.locator("article").first().waitFor();
  for (const width of [320, 700, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const problems = await page.locator("article").evaluateAll((cards) => cards.filter((card) => {
      const badge = card.querySelector("h2 + span").getBoundingClientRect();
      const button = card.querySelector("button").getBoundingClientRect();
      const apart = badge.right <= button.left || badge.left >= button.right || badge.bottom <= button.top || badge.top >= button.bottom;
      return !apart || card.scrollWidth > card.clientWidth;
    }).map((card) => card.querySelector("h2").textContent));
    assert.deepEqual(problems, [], `at ${width}px`);
  }
});

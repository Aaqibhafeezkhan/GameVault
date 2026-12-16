import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

// Run npm run test:browser with Chrome installed, or set BROWSER_CHANNEL=msedge.
test("Minesweeper activates focused cells with native keyboard input", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  for (const key of ["Enter", "Space"]) {
    for (const flag of [false, true]) {
      await t.test(key + (flag ? " flags and unflags" : " reveals"), async (t) => {
        const page = await browser.newPage();
        t.after(() => page.close());
        await page.goto(server.resolvedUrls.local[0] + "#/game/minesweeper");
        await page.getByRole("button", { name: /^Easy/ }).click();
        if (flag) await page.getByRole("button", { name: "Flag mode" }).press(key);

        const grid = page.getByRole("grid");
        const cell = grid.getByRole("button").first();
        const checkName = async (name) => {
          assert.equal(await grid.getByRole("button", { name, exact: true }).count(), 1);
        };
        await cell.focus();
        await checkName("Row 1, column 1: covered");
        await page.keyboard.press(key);
        if (flag) {
          assert.equal(await cell.textContent(), "🚩");
          await checkName("Row 1, column 1: flagged");
          await page.keyboard.press(key);
          await checkName("Row 1, column 1: covered");
        } else {
          await checkName(/^Row 1, column 1: (empty|[1-8] adjacent mines?)$/);
        }
      });
    }
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("shared transitions follow the motion preference and keep state and focus", async (t) => {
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

  for (const reducedMotion of ["no-preference", "reduce"]) {
    await t.test(reducedMotion, async (t) => {
      const reduced = reducedMotion === "reduce";
      const page = await browser.newPage({ reducedMotion });
      t.after(() => page.close());

      const hoverStyle = async (locator) => {
        await locator.hover();
        // Wait for transitions to end instead of sleeping.
        return locator.evaluate(async (element) => {
          await Promise.allSettled(element.getAnimations().map((animation) => animation.finished));
          const { transform, transitionDuration } = getComputedStyle(element);
          return { moved: transform !== "none", seconds: Math.max(...transitionDuration.split(",").map(parseFloat)) };
        });
      };
      const checkHover = async (locator, name) => {
        const { moved, seconds } = await hoverStyle(locator);
        assert.equal(moved, !reduced, `${name} hover movement`);
        assert.equal(seconds < 0.001, reduced, `${name} transition duration ${seconds}s`);
      };

      await page.goto(`${server.resolvedUrls.local[0]}#/`);
      const card = page.locator("article").first();
      await card.waitFor();
      await checkHover(card, "catalog card");
      assert.equal(
        await page.evaluate(() => getComputedStyle(document.documentElement).scrollBehavior),
        reduced ? "auto" : "smooth",
      );

      await page.goto(`${server.resolvedUrls.local[0]}#/game/tic-tac-toe`);
      const pause = page.getByRole("button", { name: "Pause game", exact: true });
      await pause.waitFor();
      await checkHover(pause, "pause button");

      await pause.click();
      const resume = page.getByRole("button", { name: "Resume Game" });
      await resume.waitFor();
      assert.equal(await resume.evaluate((element) => element === document.activeElement), true);
      await checkHover(resume, "resume button");

      await resume.click();
      await page.getByRole("dialog").waitFor({ state: "detached" });
      assert.equal(await pause.evaluate((element) => element === document.activeElement), true);
    });
  }
});

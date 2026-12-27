import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("the volume slider works with the keyboard while a game uses the arrow keys", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  await page.goto(`${server.resolvedUrls.local[0]}#/game/2048`);
  const slider = page.getByRole("slider", { name: "Master volume" });
  assert.equal(await slider.inputValue(), "100");
  await page.evaluate(() => {
    window.arrowKeysSeen = 0;
    window.addEventListener("keydown", (event) => { if (event.key.startsWith("Arrow")) window.arrowKeysSeen += 1; });
  });

  await slider.focus();
  await page.keyboard.press("ArrowLeft");
  await page.keyboard.press("ArrowDown");
  assert.equal(await slider.inputValue(), "90");
  assert.equal(await page.evaluate(() => window.arrowKeysSeen), 0, "the game does not see slider keys");
  await page.keyboard.press("Home");
  assert.equal(await slider.inputValue(), "0");
  await page.keyboard.press("ArrowRight");

  await page.reload();
  assert.equal(await slider.inputValue(), "5");
  const controls = await slider.locator("..").boundingBox();
  assert.ok(controls.x >= 0 && controls.x + controls.width <= 320, "the controls fit a narrow screen");
});

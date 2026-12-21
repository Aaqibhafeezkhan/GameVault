import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Sudoku fits narrow touch screens without shrinking the desktop board", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  for (const width of [360, 390, 1024]) {
    await t.test(`${width}px viewport`, async (t) => {
      const mobile = width < 400;
      const page = await browser.newPage({
        viewport: { width, height: 800 },
        isMobile: mobile,
        hasTouch: mobile,
        reducedMotion: "reduce",
      });
      t.after(() => page.close());

      await page.goto(server.resolvedUrls.local[0] + "#/game/sudoku");
      const easy = page.getByRole("button", { name: "Easy (36 clues)", exact: true });
      if (mobile) await easy.tap();
      else await easy.click();

      const board = page.getByRole("region", { name: "Sudoku board" });
      await board.waitFor();
      const box = await board.boundingBox();
      assert.ok(box.x >= 0 && box.x + box.width <= width,
        `board spans x=${box.x} through ${box.x + box.width} in a ${width}px viewport`);
      assert.equal(box.width, box.height, "board remains square");
      assert.equal(await page.evaluate(() => document.documentElement.scrollWidth), width);
      if (!mobile) assert.equal(box.width, 400, "desktop board keeps its original size");

      const cells = board.locator(":scope > div");
      assert.equal(await cells.count(), 81);
      const cellBoxes = await cells.evaluateAll((nodes) =>
        nodes.map((node) => node.getBoundingClientRect().toJSON()));
      for (const rect of cellBoxes) {
        assert.ok(rect.left >= box.x && rect.right <= box.x + box.width);
        assert.ok(Math.abs(rect.width - rect.height) < 1, "cells remain square");
      }

      if (mobile) {
        for (const cell of [cells.first(), cells.nth(8)]) {
          const background = () => cell.evaluate((node) => getComputedStyle(node).backgroundColor);
          const before = await background();
          await cell.tap();
          await page.waitForFunction(
            ([node, oldColor]) => getComputedStyle(node).backgroundColor !== oldColor,
            [await cell.elementHandle(), before],
          );
        }
      }
    });
  }
});

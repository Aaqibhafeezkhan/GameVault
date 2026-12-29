import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("recent runs download as CSV for the current game only", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 320, height: 640 } });
  await page.addInitScript(() => {
    const at = (day) => new Date(2026, 0, day, 8, 30, 15).getTime();
    window.localStorage.setItem("gv_history_Tic-Tac-Toe", JSON.stringify([{ score: 1, completedAt: at(2) }, { score: 3, completedAt: at(4) }]));
    window.localStorage.setItem("gv_history_Snake", JSON.stringify([{ score: 99, completedAt: at(3) }]));
  });
  await page.goto(`${server.resolvedUrls.local[0]}#/game/tic-tac-toe`);

  await page.getByRole("button", { name: "Recent runs" }).click();
  const exportButton = page.getByRole("button", { name: "Export CSV" });
  const [download] = await Promise.all([page.waitForEvent("download"), exportButton.press("Enter")]);
  assert.equal(download.suggestedFilename(), "tic-tac-toe-recent-runs.csv");
  assert.equal(
    await readFile(await download.path(), "utf8"),
    "Game,Score,Completed (local time)\r\nTic-Tac-Toe,3,2026-01-04 08:30:15\r\nTic-Tac-Toe,1,2026-01-02 08:30:15\r\n",
  );
  assert.equal(await page.getByRole("dialog").isVisible(), true);
  const dialog = await page.getByRole("dialog").boundingBox();
  assert.ok(dialog.x >= 0 && dialog.x + dialog.width <= 320, "the dialog fits a narrow screen");
});

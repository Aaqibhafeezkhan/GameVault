import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

async function startBingo(t) {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "#/game/bingo");
  await page.getByRole("button", { name: "Start Game", exact: true }).click();
  return page;
}

test("Bingo exposes column headers and a name for every card button", async (t) => {
  const page = await startBingo(t);
  const card = page.getByRole("table", { name: "Bingo card" });
  const headers = card.getByRole("columnheader");
  assert.deepEqual(await headers.allTextContents(), [..."BINGO"]);
  assert.equal(await card.locator('th[scope="col"]').count(), 5);
  const rows = card.getByRole("row");
  assert.equal(await rows.count(), 6);
  for (let r = 0; r < 5; r++) {
    const cells = rows.nth(r + 1).getByRole("cell");
    assert.equal(await cells.count(), 5);
    for (let c = 0; c < 5; c++) {
      const cell = cells.nth(c);
      const name = r === 2 && c === 2 ? "N FREE center" : `${"BINGO"[c]} ${await cell.innerText()}`;
      assert.equal(await cell.getByRole("button", { name, exact: true }).count(), 1);
    }
  }
});

test("Bingo only lets players toggle drawn numbers with the keyboard or pointer", async (t) => {
  const page = await startBingo(t);
  const card = page.getByRole("table", { name: "Bingo card" });
  const free = card.getByRole("button", { name: "N FREE center", exact: true });
  assert.equal(await free.count(), 1);
  assert.ok(await free.isDisabled());
  assert.equal(await free.getAttribute("aria-pressed"), "true");
  const numbers = card.getByRole("button", { name: /^[BINGO] \d+$/, pressed: false });
  assert.equal(await numbers.count(), 24);
  assert.equal(await numbers.and(page.locator(":enabled")).count(), 0);

  // The first draw on the card gives us one enabled cell, regardless of the shuffle.
  const draw = page.getByRole("button", { name: "Draw Number" });
  const cell = card.getByRole("button", { name: /^[BINGO] \d+$/, disabled: false });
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

test("restarting Bingo clears previous draws and restores a full bag", async (t) => {
  const page = await startBingo(t);
  const draw = page.getByRole("button", { name: "Draw Number" });
  await draw.click();
  await page.getByRole("button", { name: "Restart game" }).click();
  await page.getByRole("button", { name: "Start Game", exact: true }).click();

  assert.ok(await page.getByText("0 numbers drawn", { exact: true }).isVisible());
  const card = page.getByRole("table", { name: "Bingo card" });
  assert.equal(await card.getByRole("button", { name: /^[BINGO] \d+$/, disabled: false }).count(), 0);
  for (let i = 0; i < 75; i++) await draw.click();
  assert.ok(await draw.isDisabled());
  assert.ok(await page.getByText("75 numbers drawn", { exact: true }).isVisible());
});

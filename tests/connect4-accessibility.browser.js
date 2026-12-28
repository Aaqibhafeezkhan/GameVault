import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Connect Four exposes column controls and the changing board", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  await page.goto(server.resolvedUrls.local[0] + "#/game/connect4");
  await page.getByRole("button", { name: "vs Human" }).click();

  const board = page.getByRole("table", { name: "Connect Four board" });
  assert.equal(await board.count(), 1);
  const rows = board.getByRole("row");
  assert.equal(await rows.count(), 6);
  for (let r = 0; r < 6; r++) {
    assert.equal(await rows.nth(r).getByRole("cell").count(), 7);
    assert.equal(await rows.nth(r).getByRole("cell", { name: `Row ${r + 1}, column 7: empty` }).count(), 1);
  }
  const column = (n) => page.getByRole("button", { name: `Drop in column ${n}`, exact: true });
  for (let c = 1; c <= 7; c++) assert.equal(await column(c).isEnabled(), true);
  const disc = (r, state) => board.getByRole("cell", { name: `Row ${r}, column 1: ${state}`, exact: true });

  await column(1).focus();
  await page.keyboard.press("Enter");
  assert.equal(await disc(6, "Player 1").count(), 1);
  await page.keyboard.press("Space");
  assert.equal(await disc(5, "Player 2").count(), 1);
  await disc(4, "empty").click();
  assert.equal(await disc(4, "Player 1").count(), 1);
  for (let move = 0; move < 3; move++) await column(1).click();
  assert.equal(await column(1).isDisabled(), true);
  assert.equal(await column(2).isEnabled(), true);
  assert.equal(await disc(1, "Player 2").count(), 1);

  // A full column remains discoverable by keyboard, but activating it cannot spend a turn.
  await column(1).focus();
  await page.keyboard.press("Enter");
  await page.keyboard.press("Tab");
  assert.equal(await column(2).evaluate((el) => el === document.activeElement), true);
  await page.keyboard.press("Space");
  assert.equal(await board.getByRole("cell", { name: "Row 6, column 2: Player 1", exact: true }).count(), 1);
});

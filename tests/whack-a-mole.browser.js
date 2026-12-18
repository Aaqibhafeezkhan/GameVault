import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Whack-a-Mole holes are keyboard-navigable and operable with Enter, Space, and pointer", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage();
  t.after(() => page.close());

  const pageErrors = [];
  const consoleErrors = [];
  page.on("pageerror", (error) => pageErrors.push(error.message));
  page.on("console", (msg) => {
    if (msg.type() === "error") consoleErrors.push(msg.text());
  });

  // Deterministic sequence: Hole 1 (0), Hole 5 (4), Hole 9 (8).
  await page.addInitScript(() => {
    const rolls = [0, 0.5, 0.99];
    let idx = 0;
    Math.random = () => rolls[idx++ % rolls.length];
  });

  await page.goto(server.resolvedUrls.local[0] + "#/game/whack-a-mole");
  await page.getByRole("button", { name: "Easy", exact: true }).click();

  const holes = page.getByRole("button", { name: /^Hole [1-9]: / });
  assert.equal(await holes.count(), 9);
  for (let i = 0; i < 9; i++) {
    const hole = page.getByRole("button", { name: `Hole ${i + 1}: empty`, exact: true });
    assert.equal(await hole.count(), 1);
    assert.equal(await hole.isDisabled(), false);
  }

  // Navigate between holes with Tab and Arrow keys, and verify clear focus-visible styling.
  const hole1 = page.getByRole("button", { name: /^Hole 1:/ });
  await hole1.focus();
  await page.keyboard.press("Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Hole 2: empty",
  );
  const focusStyles = await page.evaluate(() => {
    const style = getComputedStyle(document.activeElement);
    return {
      outlineStyle: style.outlineStyle,
      outlineWidth: parseFloat(style.outlineWidth),
      outlineColor: style.outlineColor,
    };
  });
  assert.notEqual(focusStyles.outlineStyle, "none");
  assert.ok(focusStyles.outlineWidth >= 2);
  assert.notEqual(focusStyles.outlineColor, "rgba(0, 0, 0, 0)");

  await page.keyboard.press("ArrowDown");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Hole 5: empty",
  );
  await page.keyboard.press("Shift+Tab");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Hole 4: empty",
  );

  // Activating an inactive hole with Enter and Space leaves Score at 0.
  const scoreCard = page.getByText("SCORE", { exact: true }).locator("..");
  await page.keyboard.press("Enter");
  await page.keyboard.press("Space");
  assert.equal(await scoreCard.textContent(), "SCORE0");

  // Wait for first mole (Hole 1), focus via keyboard, and whack with Enter.
  const activeHole1 = page.getByRole("button", { name: "Hole 1: mole active", exact: true });
  await activeHole1.waitFor();
  await page.keyboard.press("ArrowUp");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Hole 1: mole active",
  );
  await page.keyboard.press("Enter");
  assert.equal(await scoreCard.textContent(), "SCORE1");
  assert.equal(await page.getByRole("button", { name: "Hole 1: empty", exact: true }).count(), 1);

  // Wait for second mole (Hole 5), navigate with Arrow keys, and whack with Space.
  const activeHole5 = page.getByRole("button", { name: "Hole 5: mole active", exact: true });
  await activeHole5.waitFor();
  await page.keyboard.press("ArrowRight");
  await page.keyboard.press("ArrowDown");
  assert.equal(
    await page.evaluate(() => document.activeElement?.getAttribute("aria-label")),
    "Hole 5: mole active",
  );
  await page.keyboard.press("Space");
  assert.equal(await scoreCard.textContent(), "SCORE2");

  // Wait for third mole (Hole 9) and verify pointer interaction still works.
  const activeHole9 = page.getByRole("button", { name: "Hole 9: mole active", exact: true });
  await activeHole9.waitFor();
  await activeHole9.click();
  assert.equal(await scoreCard.textContent(), "SCORE3");
  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
});

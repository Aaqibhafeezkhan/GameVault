import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Memory Game keeps keyboard focus on a card when its match resolves", async (t) => {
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

  // Math.random() === 0.5 makes the deck shuffle comparator return 0, so the
  // deck keeps its built order and matching pairs stay adjacent: Cards 1-2, 3-4, ...
  await page.addInitScript(() => { Math.random = () => 0.5; });

  await page.goto(server.resolvedUrls.local[0] + "#/game/memory-game");
  await page.getByRole("button", { name: /^Easy/ }).click();

  const cards = page.getByRole("button", { name: /^Card \d+, / });
  assert.equal(await cards.count(), 16);

  const activeLabel = () =>
    page.evaluate(() => document.activeElement?.getAttribute("aria-label"));

  // Flip the first card of the pair with Enter.
  const card1 = page.getByRole("button", { name: "Card 1, face down", exact: true });
  await card1.waitFor();
  const card1Box = await card1.boundingBox();
  assert.ok(card1Box && card1Box.width > 0 && card1Box.height > 0, "Card 1 has usable bounds");
  await card1.focus();
  assert.equal(await activeLabel(), "Card 1, face down");
  await page.keyboard.press("Enter");
  const faceUpCard1 = page.getByRole("button", { name: /^Card 1, face up, symbol / });
  await faceUpCard1.waitFor();
  const pairSymbol = (await faceUpCard1.getAttribute("aria-label")).split("symbol ")[1];

  // Focus the second card of the pair and flip it with Space. The match
  // resolves after the 400 ms timer; focus must stay on this card instead
  // of being dropped when it becomes matched.
  const card2 = page.getByRole("button", { name: "Card 2, face down", exact: true });
  await card2.focus();
  assert.equal(await activeLabel(), "Card 2, face down");
  await page.keyboard.press("Space");

  const matchedCard2 = page.getByRole("button", { name: /^Card 2, matched, symbol / });
  await matchedCard2.waitFor();
  const matchedLabel = await matchedCard2.getAttribute("aria-label");
  assert.equal(matchedLabel, `Card 2, matched, symbol ${pairSymbol}`);
  assert.equal(await activeLabel(), matchedLabel);
  assert.deepEqual(
    await page.evaluate(() => ({
      disabled: document.activeElement.disabled,
      ariaDisabled: document.activeElement.getAttribute("aria-disabled"),
    })),
    { disabled: false, ariaDisabled: "true" },
  );

  // Tab continues predictably to the next card, and Shift+Tab returns.
  await page.keyboard.press("Tab");
  assert.equal(await activeLabel(), "Card 3, face down");
  await page.keyboard.press("Shift+Tab");
  assert.equal(await activeLabel(), matchedLabel);

  // Activating the matched card again changes neither moves nor matches.
  await page.keyboard.press("Enter");
  assert.equal(await page.getByText("Moves: 1", { exact: true }).count(), 1);
  assert.equal(await page.getByText("Matches: 1/8", { exact: true }).count(), 1);
  assert.equal(await activeLabel(), matchedLabel);

  assert.deepEqual(pageErrors, []);
  assert.deepEqual(consoleErrors, []);
});


test("Memory Game keeps its grid usable without horizontal overflow at mobile and desktop widths", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 375, height: 900 } });
  t.after(() => page.close());
  await page.addInitScript(() => { Math.random = () => 0.5; });
  await page.goto(server.resolvedUrls.local[0] + "#/game/memory-game");
  await page.getByRole("button", { name: /^Easy/ }).click();

  const firstCard = page.getByRole("button", { name: "Card 1, face down", exact: true });
  const grid = firstCard.locator("xpath=..");
  for (const width of [320, 375, 1280]) {
    await page.setViewportSize({ width, height: 900 });
    const gridBox = await grid.boundingBox();
    const cardBox = await firstCard.boundingBox();
    assert.ok(gridBox && gridBox.width > 0 && gridBox.height > 0, `grid has visible bounds at ${width}px`);
    assert.ok(cardBox && cardBox.width > 0 && cardBox.height > 0, `card has visible bounds at ${width}px`);
    assert.ok(gridBox.x >= 0 && gridBox.x + gridBox.width <= width, `grid stays inside ${width}px viewport`);
    assert.equal(await page.evaluate(() => document.documentElement.scrollWidth <= window.innerWidth), true,
      `page has no horizontal overflow at ${width}px`);

    await firstCard.click();
    await page.getByRole("button", { name: /^Card 1, face up, symbol / }).waitFor();
    const secondCard = page.getByRole("button", { name: "Card 2, face down", exact: true });
    await secondCard.focus();
    await page.keyboard.press("Enter");
    await page.getByRole("button", { name: /^Card 2, matched, symbol / }).waitFor();

    if (width !== 1280) {
      await page.getByRole("button", { name: "Restart", exact: true }).click();
    }
  }
});

import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("personal best composes with catalog filters and survives browser history", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch(
    process.env.BROWSER_EXECUTABLE_PATH
      ? { executablePath: process.env.BROWSER_EXECUTABLE_PATH }
      : { channel: process.env.BROWSER_CHANNEL || "chrome" },
  );
  t.after(() => browser.close());

  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  t.after(() => page.close());
  await page.addInitScript(() => {
    window.localStorage.setItem("gv_best_Wordle Clone", "100");
    window.localStorage.setItem("gv_best_Tetris", "80");
    window.localStorage.setItem("gv_best_Snake", "50");
    window.localStorage.setItem("gv_best_Breakout", "50");
    window.localStorage.setItem("gv_best_Pong", "0");
    window.localStorage.setItem("gv_best_Flappy Bird", "{invalid");
    window.localStorage.setItem("gv_favorite_games", JSON.stringify(["pong", "snake", "breakout", "tetris", "wordle"]));
  });
  await page.goto(server.resolvedUrls.local[0]);

  const sort = page.getByLabel("Sort games", { exact: true });
  const search = page.getByRole("textbox", { name: "Search games" });
  const difficulty = page.getByLabel("Difficulty", { exact: true });
  const categories = page.getByRole("group", { name: "Category filters" });
  const cards = page.getByRole("link", { name: /^Play / });
  const cardNames = () => cards.evaluateAll((items) => items.map((item) => item.getAttribute("aria-label")));
  await sort.waitFor();
  const defaultOrder = await cardNames();

  await sort.selectOption("personal-best");
  await page.waitForFunction(() => new URLSearchParams(location.hash.split("?")[1]).get("sort") === "personal-best");
  assert.deepEqual((await cardNames()).slice(0, 4), ["Play Wordle Clone", "Play Tetris", "Play Snake", "Play Breakout"]);
  assert.deepEqual((await cardNames()).slice(4), defaultOrder.filter((name) => !["Play Wordle Clone", "Play Tetris", "Play Snake", "Play Breakout"].includes(name)));

  await page.goBack();
  await page.waitForFunction(() => document.querySelector("#game-sort").value === "default");
  assert.deepEqual(await cardNames(), defaultOrder);
  await page.goForward();
  await page.waitForFunction(() => document.querySelector("#game-sort").value === "personal-best");
  assert.deepEqual((await cardNames()).slice(0, 4), ["Play Wordle Clone", "Play Tetris", "Play Snake", "Play Breakout"]);

  await categories.getByRole("button", { name: "Arcade", exact: true }).click();
  await difficulty.selectOption("Medium");
  assert.deepEqual((await cardNames()).slice(0, 3), ["Play Tetris", "Play Snake", "Play Breakout"]);
  await search.fill("tetris");
  assert.deepEqual(await cardNames(), ["Play Tetris"]);
  await search.fill("");
  await difficulty.selectOption("All");
  await categories.getByRole("button", { name: "Favorites", exact: true }).click();
  assert.deepEqual(await cardNames(), ["Play Wordle Clone", "Play Tetris", "Play Snake", "Play Breakout", "Play Pong"]);
  await page.reload();
  await sort.waitFor();
  assert.equal(await sort.inputValue(), "personal-best");
  assert.deepEqual(await cardNames(), ["Play Wordle Clone", "Play Tetris", "Play Snake", "Play Breakout", "Play Pong"]);
  await page.getByRole("button", { name: "Reset filters" }).click();
  assert.equal(await sort.inputValue(), "default");
  assert.deepEqual(await cardNames(), defaultOrder);
});

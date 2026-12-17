import assert from "node:assert/strict";
import test from "node:test";
import { chromium } from "playwright-core";
import { createServer } from "vite";

test("Wordle handles gameplay keys only on the board", async (t) => {
  const server = await createServer({ base: "/", server: { host: "127.0.0.1", port: 0 } });
  t.after(() => server.close());
  await server.listen();
  const browser = await chromium.launch({ channel: process.env.BROWSER_CHANNEL || "chrome" });
  t.after(() => browser.close());

  async function openWordle(t) {
    const page = await browser.newPage();
    t.after(() => page.close());
    await page.addInitScript(() => { Math.random = () => 0; }); // APPLE
    await page.goto(server.resolvedUrls.local[0] + "#/game/wordle");
    await page.getByRole("button", { name: "New Word" }).waitFor();
    return page;
  }

  const key = (page, name) => page.getByRole("button", { name, exact: true });
  const board = (page) => page.getByRole("region", { name: "Wordle board" });
  const rows = (page) => board(page).locator(":scope > div");

  await t.test("editing controls and shell buttons leave the guess unchanged", async (t) => {
    const page = await openWordle(t);
    await key(page, "A").click();
    await page.evaluate(() => {
      const wrapper = document.createElement("div");
      wrapper.innerHTML = '<input id="field"><textarea id="long"></textarea><select id="choice"><option>Option</option></select><div id="editable" contenteditable>Text</div>';
      document.body.prepend(wrapper);
    });
    for (const control of [
      page.locator("#field"), page.locator("#long"), page.locator("#choice"),
      page.locator("#editable"), key(page, "Mute sound"), key(page, "Q"),
    ]) {
      await control.press("Backspace");
      await control.press("Z");
      assert.equal(await page.getByText("A", { exact: true }).count(), 2, "A remains in the guess and keyboard");
      assert.equal(await page.getByText("Z", { exact: true }).count(), 1, "Z remains only on the keyboard");
    }
    assert.equal(await page.locator("#field").inputValue(), "Z");
  });

  await t.test("letters, Backspace and Enter work on the board", async (t) => {
    const page = await openWordle(t);
    const surface = board(page);
    assert.equal(await surface.getAttribute("tabindex", { timeout: 1500 }), "0");
    await surface.focus();
    for (const letter of "CRANP") await page.keyboard.press(letter);
    assert.equal(await rows(page).first().textContent(), "CRANP");
    assert.equal(await page.getByRole("dialog").count(), 0, "P should type rather than pause");
    await page.keyboard.press("Backspace");
    await page.keyboard.press("E");
    await page.keyboard.press("Enter");
    await page.keyboard.press("A");
    assert.equal(await rows(page).nth(0).textContent(), "CRANE");
    assert.equal(await rows(page).nth(1).textContent(), "A");
  });

  for (const activation of ["Enter", "Space"]) {
    await t.test(activation + " triggers only the focused on-screen key", async (t) => {
      const page = await openWordle(t);
      for (const letter of "CRANE") await key(page, letter).click();
      await key(page, "Q").press(activation);
      // Activating Q while the row is full has no effect, including no submission.
      await key(page, "⌫").press(activation);
      assert.equal(await page.getByText("E", { exact: true }).count(), 1, "the first row is still being edited");
      await key(page, "E").press(activation);
      await key(page, "ENTER").press(activation);
      await key(page, "A").press(activation);
      assert.equal(await page.getByText("E", { exact: true }).count(), 2, "one guess was submitted");
      assert.equal(await page.getByText("A", { exact: true }).count(), 3, "typing starts the next guess");
    });
  }
});

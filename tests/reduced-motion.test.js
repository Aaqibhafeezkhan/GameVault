import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";
import {
  getDecorativeFrame,
  getScrollBehavior,
  prefersReducedMotion,
} from "../src/utils/motion.js";

const browserWith = (matches) => ({
  matchMedia: (query) => ({ matches: query === "(prefers-reduced-motion: reduce)" && matches }),
});

test("scrolling follows the reduced-motion preference", () => {
  assert.equal(prefersReducedMotion(browserWith(true)), true);
  assert.equal(getScrollBehavior(browserWith(true)), "auto");
  assert.equal(prefersReducedMotion(browserWith(false)), false);
  assert.equal(getScrollBehavior(browserWith(false)), "smooth");
});

test("decorative motion stands still with reduced motion", () => {
  assert.equal(getDecorativeFrame(42, browserWith(false)), 42);
  assert.equal(getDecorativeFrame(42, browserWith(true)), 0);
  assert.equal(getDecorativeFrame(42, undefined), 42);
});

test("the preference is read each time, so a change applies without a reload", () => {
  let matches = false;
  const browser = { matchMedia: () => ({ matches }) };
  assert.equal(getScrollBehavior(browser), "smooth");
  matches = true;
  assert.equal(getScrollBehavior(browser), "auto");
});

test("motion stays on when the preference cannot be read", () => {
  for (const browser of [undefined, {}, { matchMedia: () => null }]) {
    assert.equal(prefersReducedMotion(browser), false);
    assert.equal(getScrollBehavior(browser), "smooth");
  }
});

test("every shared style that moves an element has a reduced-motion override", async () => {
  const shared = { GameShell: 2, HomePage: 4 };
  for (const [name, expected] of Object.entries(shared)) {
    const url = new URL(`../src/components/${name}/${name}.jsx`, import.meta.url);
    const source = await readFile(url, "utf8");
    const moved = source.match(/transform: translate[XY]\(-/g) ?? [];
    const stilled = source.match(
      /transform: translate[XY]\(-[^{}]*(?:\$\{[^{}]*\}[^{}]*)*@media \(prefers-reduced-motion: reduce\) \{\s*transform: none;/g,
    ) ?? [];
    assert.equal(moved.length, expected, `${name} moving styles`);
    assert.equal(stilled.length, expected, `${name} reduced-motion overrides`);
  }
});


test("reduced motion removes animation and transition delays", async () => {
  const url = new URL("../src/styles/GlobalStyle.js", import.meta.url);
  const source = await readFile(url, "utf8");
  const block = source.split('@media (prefers-reduced-motion: reduce) {')[1];
  assert.ok(block, "the global reduced-motion rule exists");
  assert.ok(block.includes("animation-duration: 0.01ms !important;"));
  assert.ok(block.includes("animation-delay: 0ms !important;"));
  assert.ok(block.includes("animation-iteration-count: 1 !important;"));
  assert.ok(block.includes("transition-duration: 0.01ms !important;"));
  assert.ok(block.includes("transition-delay: 0ms !important;"));
});

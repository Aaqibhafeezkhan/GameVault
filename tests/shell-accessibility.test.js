import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("game shell traps focus while overlays are open and restores the previous target", async () => {
  const source = await readFile(
    new URL("../src/components/GameShell/GameShell.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /returnFocusRef\.current = document\.activeElement/);
  assert.match(source, /querySelectorAll\(FOCUSABLE_SELECTOR\)/);
  assert.match(source, /first\.focus\(\)/);
  assert.match(source, /last\.focus\(\)/);
  assert.match(source, /target\.isConnected/);
  assert.match(source, /target\.focus\(\)/);
});

test("pause shortcut ignores text inputs and is documented in shared game guidance", async () => {
  const source = await readFile(
    new URL("../src/components/GameShell/GameShell.jsx", import.meta.url),
    "utf8",
  );
  assert.match(source, /event\.key\.toLowerCase\(\) !== "p"/);
  assert.match(source, /\["INPUT", "TEXTAREA", "SELECT", "BUTTON"\]/);
  assert.match(source, /Press P to pause or resume/);
});

test("category filters keep compact touch targets on small or touch screens", async () => {
  const source = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  const buttonStyles = source.match(
    /const SFilterBtn = styled\.button`([\s\S]*?)`;/,
  )?.[1];
  assert.ok(buttonStyles, "category filter button styles must exist");
  assert.match(
    buttonStyles,
    /@media \(max-width: 420px\), \(pointer: coarse\)\s*\{[^}]*min-height: 44px;/,
  );
});
test("skip link targets main content and moves focus across catalog, game, and fallback routes", async () => {
  const appSource = await readFile(
    new URL("../src/App.jsx", import.meta.url),
    "utf8",
  );
  const homeSource = await readFile(
    new URL("../src/components/HomePage/HomePage.jsx", import.meta.url),
    "utf8",
  );
  const shellSource = await readFile(
    new URL("../src/components/GameShell/GameShell.jsx", import.meta.url),
    "utf8",
  );

  assert.match(
    appSource,
    /<SkipLink[^>]*href="#main-content"[^>]*onClick=\{handleSkipToMain\}/,
  );
  assert.match(
    appSource,
    /function handleSkipToMain\([\s\S]*?getElementById\("main-content"\)[\s\S]*?scrollIntoView[\s\S]*?focus\(\{\s*preventScroll:\s*true\s*\}\)/,
  );
  assert.match(appSource, /<main[^>]*id="main-content"[^>]*tabIndex=\{-1\}/);
  assert.match(homeSource, /<SGrid[^>]*id="main-content"[^>]*tabIndex=\{-1\}/);
  assert.match(
    shellSource,
    /<SContent[^>]*id="main-content"[^>]*tabIndex=\{-1\}/,
  );
});

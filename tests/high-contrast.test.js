import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

test("game shell exposes a persisted opt-in high-contrast setting for shared controls", async () => {
  const source = await readFile(new URL("../src/components/GameShell/GameShell.jsx", import.meta.url), "utf8");
  assert.match(source, /useLocalStorage\("gv_high_contrast", false\)/);
  assert.match(source, /aria-label="High-contrast game interface"/);
  assert.match(source, /aria-pressed=\{Boolean\(highContrast\)\}/);
  assert.match(source, /data-high-contrast=\{highContrast \? "true" : undefined\}/);
  assert.match(source, /data-contrast-surface/);
  assert.match(source, /#ffeb3b/);
});

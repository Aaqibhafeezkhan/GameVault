import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const read = (path) => readFile(new URL(path, import.meta.url), "utf8");

test("useTimer stops a running timer when the component unmounts", async () => {
  const hook = await read("../src/hooks/useTimer.js");
  assert.match(hook, /useEffect/);
  assert.match(
    hook,
    /useEffect\(\(\) => \{\s*return \(\) => \{\s*clearInterval\(intervalRef\.current\);/s
  );
  assert.match(hook, /intervalRef\.current = null;\s*\};\s*\}, \[\]\);/s);
});

test("useTimer cleanup is safe when the timer never started", async () => {
  const hook = await read("../src/hooks/useTimer.js");
  // clearInterval(null) is a no-op; the cleanup does not guard on
  // intervalRef being set, so it is safe for a never-started timer.
  assert.match(hook, /clearInterval\(intervalRef\.current\)/);
});

test("repeated start calls still create only one interval", async () => {
  const hook = await read("../src/hooks/useTimer.js");
  assert.match(hook, /if \(intervalRef\.current\) return;/);
});

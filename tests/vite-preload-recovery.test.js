import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { installVitePreloadRecovery } from "../src/utils/vitePreloadRecovery.js";

function createBrowser() {
  const listeners = new Map();
  const values = new Map();
  let reloads = 0;
  const storage = {
    getItem: (key) => values.get(key) ?? null,
    setItem: (key, value) => values.set(key, value),
  };
  const windowObject = {
    sessionStorage: storage,
    location: { reload: () => reloads++ },
    addEventListener: (name, callback) => listeners.set(name, callback),
    removeEventListener: (name, callback) => {
      if (listeners.get(name) === callback) listeners.delete(name);
    },
  };
  return {
    windowObject,
    storage,
    handler: () => listeners.get("vite:preloadError"),
    reloadCount: () => reloads,
    listenerCount: () => listeners.size,
  };
}

function preloadError() {
  return {
    defaultPrevented: false,
    preventDefault() {
      this.defaultPrevented = true;
    },
  };
}

test("reloads once when a lazy Vite chunk cannot be loaded", () => {
  const browser = createBrowser();
  const dispose = installVitePreloadRecovery(browser.windowObject, () => 1_000);
  const event = preloadError();

  browser.handler()(event);

  assert.equal(event.defaultPrevented, true);
  assert.equal(browser.reloadCount(), 1);
  assert.equal(browser.storage.getItem("gv_vite_preload_recovery_attempt"), "1000");
  dispose();
  assert.equal(browser.listenerCount(), 0);
});

test("does not loop when the refreshed page also cannot load a chunk", () => {
  const browser = createBrowser();
  const dispose = installVitePreloadRecovery(browser.windowObject, () => 1_000);

  const first = preloadError();
  browser.handler()(first);
  const second = preloadError();
  browser.handler()(second);

  assert.equal(first.defaultPrevented, true);
  assert.equal(second.defaultPrevented, false);
  assert.equal(browser.reloadCount(), 1);
  dispose();
});

test("allows a later recovery attempt after the retry window", () => {
  const browser = createBrowser();
  let timestamp = 1_000;
  const dispose = installVitePreloadRecovery(browser.windowObject, () => timestamp);

  browser.handler()(preloadError());
  timestamp += 30_000;
  const next = preloadError();
  browser.handler()(next);

  assert.equal(next.defaultPrevented, true);
  assert.equal(browser.reloadCount(), 2);
  dispose();
});

test("leaves the normal error path in place when session storage is unavailable", () => {
  const browser = createBrowser();
  Object.defineProperty(browser.windowObject, "sessionStorage", {
    get() {
      throw new Error("Storage access denied");
    },
  });

  const dispose = installVitePreloadRecovery(browser.windowObject, () => 1_000);
  assert.equal(browser.listenerCount(), 0);
  assert.equal(browser.reloadCount(), 0);
  dispose();
});

test("sets cache policy for the HTML entrypoint and hashed assets", async () => {
  const config = JSON.parse(
    await readFile(new URL("../vercel.json", import.meta.url), "utf8"),
  );
  const cacheControl = (source) =>
    config.headers
      .find((rule) => rule.source === source)
      ?.headers.find((header) => header.key.toLowerCase() === "cache-control")
      ?.value;

  assert.match(cacheControl("/"), /no-store/);
  assert.match(cacheControl("/index.html"), /no-store/);
  assert.match(cacheControl("/assets/(.*)"), /immutable/);
});

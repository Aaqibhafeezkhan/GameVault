import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";

const publicDir = new URL("../public/", import.meta.url);

async function readManifest() {
  const text = await readFile(new URL("manifest.webmanifest", publicDir), "utf8");
  return JSON.parse(text);
}

// Width and height live in the PNG IHDR chunk, right after the 8-byte
// signature, the 4-byte chunk length and the "IHDR" type.
function pngSize(buffer) {
  assert.deepEqual([...buffer.subarray(0, 8)], [0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]);
  assert.equal(buffer.toString("ascii", 12, 16), "IHDR");
  return { width: buffer.readUInt32BE(16), height: buffer.readUInt32BE(20) };
}

test("manifest declares the installability fields with base-relative paths", async () => {
  const manifest = await readManifest();
  assert.equal(manifest.name, "GameVault — 54 Browser Games");
  assert.equal(manifest.short_name, "GameVault");
  assert.equal(manifest.display, "standalone");
  assert.match(manifest.theme_color, /^#[0-9a-f]{6}$/i);
  assert.match(manifest.background_color, /^#[0-9a-f]{6}$/i);
  // Relative start_url/scope resolve against the manifest location, so the
  // same build works at the Vercel root and under the /GameVault/ Pages base.
  assert.equal(manifest.start_url, ".");
  assert.equal(manifest.scope, ".");
  for (const icon of manifest.icons) {
    assert.ok(!icon.src.startsWith("/"), `icon src must stay relative: ${icon.src}`);
  }
});

test("manifest icons exist at the declared sizes, including a maskable icon", async () => {
  const manifest = await readManifest();
  const byPurposeAndSize = new Map(
    manifest.icons.map((icon) => [`${icon.purpose} ${icon.sizes}`, icon]),
  );
  for (const key of ["any 192x192", "any 512x512", "maskable 512x512"]) {
    assert.ok(byPurposeAndSize.has(key), `missing icon: ${key}`);
  }
  for (const icon of manifest.icons) {
    assert.equal(icon.type, "image/png");
    const [width, height] = icon.sizes.split("x").map(Number);
    const buffer = await readFile(new URL(icon.src, publicDir));
    assert.deepEqual(pngSize(buffer), { width, height }, icon.src);
  }
});

test("index.html links the manifest and matching theme-color relatively", async () => {
  const [manifest, html] = await Promise.all([
    readManifest(),
    readFile(new URL("../index.html", import.meta.url), "utf8"),
  ]);
  assert.match(html, /<link rel="manifest" href="\.\/manifest\.webmanifest" \/>/);
  const theme = html.match(/<meta name="theme-color" content="([^"]+)" \/>/);
  assert.ok(theme, "theme-color meta is present");
  assert.equal(theme[1], manifest.theme_color);
  assert.match(html, /<link rel="apple-touch-icon" href="\.\/icons\/icon-192\.png" \/>/);
});

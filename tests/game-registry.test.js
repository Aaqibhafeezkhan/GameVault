import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gamesData } from '../src/data/gamesData.js';

test('every catalog slug has exactly one lazy component registration', async () => {
  const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const block = source.match(/const GameComponents = \{([\s\S]*?)\n\};/);
  assert.ok(block, 'GameComponents registry must exist');
  const slugs = [...block[1].matchAll(/^\s*(?:"([^"]+)"|([\w$]+))\s*:/gm)]
    .map(match => match[1] || match[2]);
  const catalog = gamesData.map(game => game.slug);
  assert.equal(new Set(slugs).size, slugs.length, 'Registry must not contain duplicate slugs');
  assert.equal(new Set(catalog).size, catalog.length, 'Catalog must not contain duplicate slugs');
  assert.deepEqual([...slugs].sort(), [...catalog].sort(), 'Every game catalog slug must resolve to a registered game component');
});

test('unknown game paths render an explicit fallback', async () => {
  const source = await readFile(new URL('../src/App.jsx', import.meta.url), 'utf8');
  const catalogRoute = source.indexOf('path={`/game/${game.slug}`}');
  const fallbackRoutes = [...source.matchAll(/path="\/game\/:slug" element=\{<UnknownGameRoute \/>\}/g)];
  assert.ok(catalogRoute >= 0);
  assert.equal(fallbackRoutes.length, 1);
  assert.ok(fallbackRoutes[0].index > catalogRoute);
  assert.match(source, /Game not found/);
});

test('the navbar game count uses the catalog length', async () => {
  const source = await readFile(new URL('../src/components/Navbar/Navbar.jsx', import.meta.url), 'utf8');
  assert.match(source, /<SCount>\{gamesData\.length\} GAMES<\/SCount>/);
});

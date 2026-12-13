import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { gamesData } from '../src/data/gamesData.js';

test('the navbar game count comes from the catalog, not a hardcoded number', async () => {
  const source = await readFile(new URL('../src/components/Navbar/Navbar.jsx', import.meta.url), 'utf8');
  assert.doesNotMatch(source, /"50 GAMES"/, 'the count must not be a literal');
  const count = source.match(/const GAMES_COUNT = `\$\{gamesData\.length\} GAMES`;/);
  assert.ok(count, 'GAMES_COUNT must be built from gamesData.length');
  assert.match(source, /<SCount>\{GAMES_COUNT\}<\/SCount>/);
  assert.ok(gamesData.length > 0, 'the catalog must not be empty');
});

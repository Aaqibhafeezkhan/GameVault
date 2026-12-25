import test from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';

const read = (path) => readFile(new URL(path, import.meta.url), 'utf8');

test('global styles shorten shared motion and clear delays under reduced motion', async () => {
  const source = await read('../src/styles/GlobalStyle.js');
  const reduced = source.match(/@media \(prefers-reduced-motion: reduce\) \{([\s\S]*?)\n  \}\n`;/)[1];
  assert.match(reduced, /scroll-behavior: auto/);
  assert.match(reduced, /animation-delay: 0ms !important/);
  assert.match(reduced, /animation-duration: 0\.01ms !important/);
  assert.match(reduced, /animation-iteration-count: 1 !important/);
  assert.match(reduced, /transition-delay: 0ms !important/);
  assert.match(reduced, /transition-duration: 0\.01ms !important/);
  // Focus indication must survive the reduced-motion rules.
  assert.match(source, /:focus-visible \{\s+outline:/);
  assert.doesNotMatch(reduced, /outline:\s*none/);
});

test('normal motion stays available outside the reduced-motion preference', async () => {
  const [home, shell] = await Promise.all([
    read('../src/components/HomePage/HomePage.jsx'),
    read('../src/components/GameShell/GameShell.jsx'),
  ]);
  assert.match(home, /transform: translateY\(-3px\)/);
  assert.match(home, /transition: transform 160ms ease-out/);
  assert.match(shell, /transform: translateY\(-1px\)/);
  assert.match(shell, /transition: transform 150ms ease-out/);
});

test('shared hover lifts do not move elements under reduced motion', async () => {
  const [home, shell] = await Promise.all([
    read('../src/components/HomePage/HomePage.jsx'),
    read('../src/components/GameShell/GameShell.jsx'),
  ]);
  // Catalog filter, surprise button, game card, and play hint.
  assert.equal(home.match(/@media \(prefers-reduced-motion: reduce\)/g).length, 4);
  assert.equal(home.match(/&:hover \{ transform: none; \}/g).length, 3);
  assert.match(home, /@media \(prefers-reduced-motion: reduce\) \{\s+transform: none;/);
  // GameShell icon and modal buttons; color feedback remains.
  assert.equal(shell.match(/@media \(prefers-reduced-motion: reduce\)/g).length, 2);
  assert.match(shell, /&:hover:not\(:disabled\) \{ transform: none; \}/);
  assert.match(shell, /&:hover \{ transform: none; \}/);
});

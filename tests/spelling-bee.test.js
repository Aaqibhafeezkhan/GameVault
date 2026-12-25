import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { createServer } from 'vite';
import { canSpeak, promptWord } from '../src/games/SpellingBee/prompt.js';

function speechBrowser(t) {
  const spoken = [];
  globalThis.window = {
    speechSynthesis: {
      cancel() { spoken.push('cancel'); },
      speak({ text, rate }) { spoken.push({ text, rate }); },
    },
    SpeechSynthesisUtterance: class {
      constructor(text) { this.text = text; }
    },
  };
  t.after(() => { delete globalThis.window; });
  return spoken;
}

test('speech prompts keep the word hidden and use the original rate', (t) => {
  const spoken = speechBrowser(t);
  assert.equal(canSpeak(), true);
  assert.equal(promptWord('height'), null);
  assert.deepEqual(spoken, ['cancel', { text: 'height', rate: 0.85 }]);
});

for (const missing of ['speechSynthesis', 'SpeechSynthesisUtterance']) {
  test(`preview the word as text without ${missing}`, (t) => {
    const spoken = speechBrowser(t);
    delete window[missing];
    assert.equal(canSpeak(), false);
    assert.equal(promptWord('height'), 'height');
    assert.deepEqual(spoken, []);
  });
}

test('answer feedback is announced through a polite live region', async (t) => {
  const server = await createServer({
    server: { middlewareMode: true, hmr: false, ws: false },
    appType: 'custom',
    ssr: { noExternal: ['styled-components'] },
    plugins: [{
      name: 'test-game-shell',
      enforce: 'pre',
      load(id) {
        if (id.endsWith('/GameShell/GameShell.jsx')) return `
          export const shell = { setScore() {}, setGameOver() {} };
          export const useGameShell = () => shell;
        `;
      },
    }],
  });
  t.after(() => server.close());
  const { default: SpellingBee } = await server.ssrLoadModule('/src/games/SpellingBee/index.jsx');

  for (const outcome of ['correct', 'wrong']) {
    await t.test(outcome, (t) => {
      // No speech synthesis: the word is previewed as text, so the test can
      // read the expected spelling from the preview instead of assuming it.
      const previousWindow = globalThis.window;
      globalThis.window = {};
      let tree;
      t.after(() => {
        if (tree) act(() => tree.unmount());
        if (previousWindow === undefined) delete globalThis.window;
        else globalThis.window = previousWindow;
      });
      act(() => { tree = create(createElement(SpellingBee)); });

      const button = (label) => tree.root.findAll((node) =>
        typeof node.type === 'string' && node.props.children === label)[0];
      const feedback = () => tree.root.findByProps({ 'aria-live': 'polite' });

      act(() => button('Start').props.onClick());
      const word = tree.root.findByProps({ id: 'spelling-preview' }).props.children;
      assert.equal(typeof word, 'string');
      assert.ok(word.length > 0);

      // The live region is mounted (empty) before any answer, so assistive
      // technology registers it before the feedback text arrives.
      assert.equal(feedback().props.role, 'status');
      assert.equal(feedback().props['aria-atomic'], 'true');
      assert.equal(feedback().props.children, '');

      act(() => button('Hide and Spell').props.onClick());
      const input = tree.root.findByProps({ id: 'spelling-input' });
      act(() => input.props.onChange({
        target: { value: outcome === 'correct' ? word : `${word}x` },
      }));
      // Typing must not announce anything.
      assert.equal(feedback().props.children, '');

      act(() => button('Submit').props.onClick());
      assert.equal(
        feedback().props.children,
        outcome === 'correct' ? '✓ Correct!' : `✗ The correct spelling is: ${word}`,
      );
      assert.equal(feedback().props.$type, outcome);
      // Exactly one polite live region carries the feedback.
      assert.equal(
        tree.root.findAll((node) =>
          typeof node.type === 'string' && node.props['aria-live'] === 'polite').length,
        1,
      );
    });
  }
});

import test from 'node:test';
import assert from 'node:assert/strict';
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

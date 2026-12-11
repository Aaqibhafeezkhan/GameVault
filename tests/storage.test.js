import test from 'node:test';
import assert from 'node:assert/strict';
import { readStoredValue, writeStoredValue } from '../src/hooks/useLocalStorage.js';

test('stored JSON values are read and malformed values fall back safely', () => {
  const valid = { getItem: () => '{"favorites":["snake"]}' };
  assert.deepEqual(readStoredValue('favorites', [], valid), { favorites: ['snake'] });
  const malformed = { getItem: () => '{not json' };
  assert.deepEqual(readStoredValue('favorites', [], malformed), []);
  const unavailable = { getItem: () => { throw new Error('storage blocked'); } };
  assert.deepEqual(readStoredValue('favorites', ['fallback'], unavailable), ['fallback']);
});

test('storage write failures do not break game state updates', () => {
  const valid = { setItem(key, value) { this.value = [key, value]; } };
  assert.equal(writeStoredValue('recent', [{slug:'snake'}], valid), true);
  assert.deepEqual(valid.value, ['recent', '[{"slug":"snake"}]']);
  const unavailable = { setItem() { throw new Error('quota exceeded'); } };
  assert.equal(writeStoredValue('recent', [], unavailable), false);
});

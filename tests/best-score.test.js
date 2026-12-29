import test from 'node:test';
import assert from 'node:assert/strict';
import { bestScoreKey, getStoredBest, recordBestScore, resetBestScore } from '../src/utils/bestScore.js';

function memoryStorage() {
  const entries = new Map();
  const writes = [];
  return {
    getItem: key => entries.get(key) ?? null,
    setItem(key, value) {
      entries.set(key, value);
      writes.push([key, value]);
    },
    removeItem: key => entries.delete(key),
    writes,
  };
}

test('a lower or equal score does not replace the current stored record', () => {
  const storage = memoryStorage();
  assert.equal(recordBestScore('Snake', 80, storage), 80);
  assert.equal(recordBestScore('Snake', 40, storage), 80);
  assert.equal(recordBestScore('Snake', 80, storage), 80);
  assert.deepEqual(storage.writes, [[bestScoreKey('Snake'), '80']]);

  assert.equal(recordBestScore('Snake', 100, storage), 100);
  assert.equal(getStoredBest('Snake', storage), 100);
  assert.equal(storage.writes.length, 2);
});

test('best scores stay isolated by game and malformed records can recover', () => {
  const storage = memoryStorage();
  storage.setItem(bestScoreKey('Maze'), '{not JSON');
  assert.equal(getStoredBest('Maze', storage), 0);
  assert.equal(recordBestScore('Maze', 25, storage), 25);
  assert.equal(recordBestScore('Snake', 10, storage), 10);
  assert.equal(getStoredBest('Maze', storage), 25);
  assert.equal(getStoredBest('Snake', storage), 10);
  assert.equal(recordBestScore('Snake', Infinity, storage), 10);
  assert.equal(getStoredBest('Missing', storage), 0);
});

test('unavailable storage never blocks play or writes over an unread record', () => {
  let writes = 0;
  const unreadableStorage = {
    getItem() { throw new Error('storage blocked'); },
    setItem() { writes++; },
  };
  assert.equal(getStoredBest('Snake', unreadableStorage), 0);
  assert.equal(recordBestScore('Snake', 40, unreadableStorage), 40);
  assert.equal(writes, 0);

  const fullStorage = {
    getItem: () => '80',
    setItem() { throw new Error('quota exceeded'); },
  };
  assert.equal(recordBestScore('Snake', 100, fullStorage), 100);
  assert.equal(getStoredBest('Snake', fullStorage), 80);
});

test('resetBestScore removes only one game record and reports storage failures', () => {
  const storage = memoryStorage();
  recordBestScore('Snake', 80, storage);
  recordBestScore('Maze', 25, storage);
  assert.equal(resetBestScore('Snake', storage), true);
  assert.equal(getStoredBest('Snake', storage), 0);
  assert.equal(getStoredBest('Maze', storage), 25);

  const blocked = { getItem: () => '80', removeItem() { throw new Error('storage blocked'); } };
  assert.equal(resetBestScore('Snake', blocked), false);
});

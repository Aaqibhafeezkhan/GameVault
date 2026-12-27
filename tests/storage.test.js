import test from 'node:test';
import assert from 'node:assert/strict';
import { createElement } from 'react';
import { act, create } from 'react-test-renderer';
import { readStoredValue, writeStoredValue, useLocalStorage } from '../src/hooks/useLocalStorage.js';

function installFakeWindow(t, initialStore = {}) {
  const data = new Map(Object.entries(initialStore));
  const listeners = new Map();
  const localStorage = {
    getItem(key) {
      return data.has(key) ? data.get(key) : null;
    },
    setItem(key, value) {
      data.set(key, String(value));
    },
    removeItem(key) {
      data.delete(key);
    },
    clear() {
      data.clear();
    },
  };
  const previousWindow = globalThis.window;
  globalThis.window = {
    localStorage,
    addEventListener(type, fn) {
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type).add(fn);
    },
    removeEventListener(type, fn) {
      listeners.get(type)?.delete(fn);
    },
  };
  return {
    localStorage,
    listeners,
    emitStorage(event) {
      for (const fn of [...(listeners.get('storage') || [])]) {
        fn(event);
      }
    },
    restore() {
      if (previousWindow === undefined) delete globalThis.window;
      else globalThis.window = previousWindow;
    },
  };
}

function mountUseLocalStorage(t, env, key, initial) {
  let latest;
  function Harness() {
    latest = useLocalStorage(key, initial);
    return null;
  }

  let tree;
  let mounted = true;
  act(() => {
    tree = create(createElement(Harness));
  });
  const unmount = () => {
    if (!mounted) return;
    act(() => tree.unmount());
    mounted = false;
  };
  t.after(() => {
    unmount();
    env.restore();
  });

  return {
    get value() {
      return latest[0];
    },
    get writeFailed() {
      return latest[2];
    },
    setValue(next) {
      act(() => latest[1](next));
    },
    unmount,
  };
}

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

test('useLocalStorage reports quota failures and recovers on a same-value retry', (t) => {
  const env = installFakeWindow(t);
  const hook = mountUseLocalStorage(t, env, 'score', 0);
  hook.setValue(1);
  assert.equal(env.localStorage.getItem('score'), '1');
  assert.equal(hook.writeFailed, false);

  const original = env.localStorage.setItem;
  env.localStorage.setItem = () => { throw new DOMException('Full', 'QuotaExceededError'); };
  hook.setValue((score) => score + 1);
  assert.equal(hook.value, 2);
  assert.equal(hook.writeFailed, true);
  assert.equal(env.localStorage.getItem('score'), '1');

  env.localStorage.setItem = original;
  hook.setValue(hook.value);
  assert.equal(hook.writeFailed, false);
  assert.equal(env.localStorage.getItem('score'), '2');
});

test('useLocalStorage keeps batched updates in memory when storage access is blocked', (t) => {
  const env = installFakeWindow(t);
  Object.defineProperty(window, 'localStorage', {
    get() { throw new DOMException('Blocked', 'SecurityError'); },
  });
  const hook = mountUseLocalStorage(t, env, 'score', 0);
  act(() => {
    hook.setValue(5);
    hook.setValue((score) => score + 1);
  });
  act(() => env.emitStorage({ key: 'score', newValue: '8', storageArea: env.localStorage }));
  assert.equal(hook.value, 6);
  assert.equal(hook.writeFailed, true);
});

test('a matching storage event replaces an unsaved value and clears the failure', (t) => {
  const env = installFakeWindow(t);
  const hook = mountUseLocalStorage(t, env, 'score', 0);
  env.localStorage.setItem = () => { throw new Error('Full'); };
  hook.setValue(1);
  assert.equal(hook.writeFailed, true);
  act(() => env.emitStorage({ key: 'score', newValue: '8', storageArea: env.localStorage }));
  assert.equal(hook.writeFailed, false);
  hook.setValue((score) => score + 1);
  assert.equal(hook.value, 9);
});

test('useLocalStorage syncs matching storage events and ignores unrelated keys', (t) => {
  const env = installFakeWindow(t, { gv_favorite_games: '["snake"]' });
  const hook = mountUseLocalStorage(t, env, 'gv_favorite_games', []);

  assert.deepEqual(hook.value, ['snake']);

  act(() => {
    env.emitStorage({
      key: 'gv_favorite_games',
      newValue: '["snake","tetris"]',
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, ['snake', 'tetris']);

  act(() => {
    env.emitStorage({
      key: 'gv_other_key',
      newValue: '["ignored"]',
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, ['snake', 'tetris']);

  act(() => {
    env.emitStorage({
      key: 'gv_favorite_games',
      newValue: '["from-session"]',
      storageArea: {},
    });
  });
  assert.deepEqual(hook.value, ['snake', 'tetris']);
});

test('useLocalStorage handles removal, clear, malformed events, and same-tab updates', (t) => {
  const defaultFavorites = ['chess'];
  const env = installFakeWindow(t);
  const hook = mountUseLocalStorage(t, env, 'gv_favorite_games', defaultFavorites);

  hook.setValue((prev) => [...prev, 'pong']);
  assert.deepEqual(hook.value, ['chess', 'pong']);
  assert.equal(env.localStorage.getItem('gv_favorite_games'), '["chess","pong"]');

  act(() => {
    env.emitStorage({
      key: 'gv_favorite_games',
      newValue: null,
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, defaultFavorites);

  act(() => {
    env.emitStorage({
      key: 'gv_favorite_games',
      newValue: '["sudoku"]',
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, ['sudoku']);

  act(() => {
    env.emitStorage({
      key: null,
      newValue: null,
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, defaultFavorites);

  act(() => {
    env.emitStorage({
      key: 'gv_favorite_games',
      newValue: '{bad json',
      storageArea: env.localStorage,
    });
  });
  assert.deepEqual(hook.value, defaultFavorites);
});

test('useLocalStorage removes its storage listener on unmount', (t) => {
  const env = installFakeWindow(t);
  const hook = mountUseLocalStorage(t, env, 'gv_theme_dark', false);

  assert.equal(env.listeners.get('storage')?.size, 1);

  hook.unmount();
  assert.equal(env.listeners.get('storage')?.size, 0);
});

// Переключатель волн как в игре по умолчанию выключен и переживает перезагрузку.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const key = 'tank-penetration-game-waves:debug';

function useStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
}

test('нет ключа — отладочный круг, «1» включает волны как в игре', async t => {
  const data = new Map();
  useStorage(t, {
    getItem: item => data.get(item) ?? null,
    setItem: (item, value) => data.set(item, value),
  });
  const first = await load('./src/debug/DebugGameWaves.ts');
  assert.equal(first.DebugGameWaves.isEnabled, false);
  assert.equal(first.DebugGameWaves.toggle(), true);
  assert.equal(data.get(key), '1');
  const restored = await load('./src/debug/DebugGameWaves.ts');
  assert.equal(restored.DebugGameWaves.isEnabled, true);
  assert.equal(restored.DebugGameWaves.toggle(), false);
  assert.equal(data.get(key), '0');
});

test('чужое значение читается как отладочный круг', async t => {
  useStorage(t, { getItem: () => 'true' });
  const waves = await load('./src/debug/DebugGameWaves.ts');
  assert.equal(waves.DebugGameWaves.isEnabled, false);
});

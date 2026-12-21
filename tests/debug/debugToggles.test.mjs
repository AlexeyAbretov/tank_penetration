// Настройки дебага переживают перезагрузку, если доступно хранилище.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const keys = {
  Hitboxes: 'tank-penetration-hitbox:debug',
  FieldRuler: 'tank-penetration-ruler:debug',
  PierceMarks: 'tank-penetration-pierce-mark:debug',
  EnemyDamageDebugAbility: 'tank-penetration-enemy-damage:debug',
  ShowGear: 'tank-penetration-show-gear:debug',
  ShowWire: 'tank-penetration-show-wire:debug',
  ShowHudIcons: 'tank-penetration-show-hud-icons:debug',
};

function useStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
}

test('Каждый флаг включён при первом запуске и сохраняется под своим прежним ключом', async t => {
  const data = new Map();
  useStorage(t, {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  });
  for (const [name, key] of Object.entries(keys)) {
    const flags = await load('./tests/debug/debugToggles.mjs');
    assert.equal(data.size, 0);
    assert.equal(flags[name].isEnabled, true);
    assert.equal(flags[name].toggle(), false);
    assert.deepEqual(data, new Map([[key, '0']]));
    const restored = await load('./tests/debug/debugToggles.mjs');
    for (const other of Object.keys(keys)) {
      assert.equal(flags[other].isEnabled, other !== name);
      assert.equal(restored[other].isEnabled, other !== name);
    }
    assert.equal(restored[name].toggle(), true);
    assert.equal(data.get(key), '1');
    data.clear();
  }
});

test('Только строка «0» выключает флаг при загрузке', async t => {
  useStorage(t, { getItem: () => 'false' });
  const flags = await load('./tests/debug/debugToggles.mjs');
  for (const name of Object.keys(keys)) assert.equal(flags[name].isEnabled, true);
});

test('При запрете чтения и записи переключатели работают в памяти', async t => {
  function denied() { throw new Error('Нет доступа'); }
  useStorage(t, { getItem: denied, setItem: denied });
  const flags = await load('./tests/debug/debugToggles.mjs');
  for (const name of Object.keys(keys)) {
    assert.equal(flags[name].isEnabled, true);
    assert.equal(flags[name].toggle(), false);
    assert.equal(flags[name].isEnabled, false);
    assert.equal(flags[name].toggle(), true);
  }
});

// Глушение стрельбы в дебаге переживает перезагрузку и у танка идёт по кругу из трёх шагов.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const KEY = 'tank-penetration-weapon-quiet:debug';

function useStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
}

function memory(data) {
  return {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  };
}

test('без ключа танк и пулемёт стреляют, круг глушит сначала пулемёт, затем пушку, затем включает оба', async t => {
  const data = new Map();
  useStorage(t, memory(data));
  const { WeaponQuiet } = await load('./src/debug/WeaponQuiet.ts');
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), false);

  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), true);
  assert.deepEqual(JSON.parse(data.get(KEY)), {
    tank: false,
    machineGun: true,
    laser: false,
    flame: false,
    salvo: false,
  });

  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('tank'), true);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), true);

  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), false);

  const restored = await load('./src/debug/WeaponQuiet.ts');
  assert.equal(restored.WeaponQuiet.isQuiet('tank'), false);
  assert.equal(restored.WeaponQuiet.isQuiet('machineGun'), false);
});

test('старая запись с выключенным танком глушит и пулемёт', async t => {
  const data = new Map([[KEY, JSON.stringify({ tank: true, laser: false, flame: true, salvo: false })]]);
  useStorage(t, memory(data));
  const { WeaponQuiet } = await load('./src/debug/WeaponQuiet.ts');
  assert.equal(WeaponQuiet.isQuiet('tank'), true);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), true);
  assert.equal(WeaponQuiet.isQuiet('laser'), false);
  assert.equal(WeaponQuiet.isQuiet('flame'), true);
  assert.equal(WeaponQuiet.isQuiet('salvo'), false);
});

test('лазер, огнемёт и РСЗО по-прежнему переключаются отдельно от танка', async t => {
  const data = new Map();
  useStorage(t, memory(data));
  const { WeaponQuiet } = await load('./src/debug/WeaponQuiet.ts');
  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.toggle('laser'), true);
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), true);
  assert.equal(WeaponQuiet.isQuiet('laser'), true);
  assert.equal(WeaponQuiet.toggle('laser'), false);
});

test('при запрете чтения и записи круг танка работает в памяти', async t => {
  function denied() { throw new Error('Нет доступа'); }
  useStorage(t, { getItem: denied, setItem: denied });
  const { WeaponQuiet } = await load('./src/debug/WeaponQuiet.ts');
  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('machineGun'), true);
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('tank'), true);
  WeaponQuiet.cycleTank();
  assert.equal(WeaponQuiet.isQuiet('tank'), false);
  assert.equal(WeaponQuiet.isQuiet('machineGun'), false);
});

// Скрытие покупок в дебаге меняет вид поля и не снимает сами установки.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

function useStorage(t, storage) {
  const original = Object.getOwnPropertyDescriptor(globalThis, 'localStorage');
  t.after(() => {
    if (original) Object.defineProperty(globalThis, 'localStorage', original);
    else delete globalThis.localStorage;
  });
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, value: storage });
}

test('скрытая техника и колючка рисуют поле как до покупки, сами установки остаются', async t => {
  const data = new Map();
  useStorage(t, {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  });
  const { debugFieldGear, ShowGear, ShowWire, WavePurchases } = await load('./tests/debug/hiddenPurchases.mjs');
  const purchases = new WavePurchases();
  purchases.machineGun = {};
  purchases.wire = {};
  purchases.laser = {};
  purchases.flame = {};
  purchases.salvo = {};
  const field = debugFieldGear(purchases);
  assert.deepEqual(
    [field.machineGunOwned, field.wireOwned, field.laserOwned, field.flameOwned, field.salvoOwned],
    [true, true, true, true, true],
  );
  ShowGear.toggle();
  assert.deepEqual(
    [field.machineGunOwned, field.wireOwned, field.laserOwned, field.flameOwned, field.salvoOwned],
    [false, true, false, false, false],
  );
  assert.equal(purchases.machineGunOwned, true);
  assert.equal(purchases.wireOwned, true);
  ShowWire.toggle();
  assert.equal(field.wireOwned, false);
  assert.equal(purchases.wireOwned, true);
  ShowGear.toggle();
  ShowWire.toggle();
  assert.equal(field.machineGunOwned, true);
  assert.equal(field.wireOwned, true);
});

test('после гибели базы дебаг не возвращает технику на поле', async t => {
  const data = new Map();
  useStorage(t, {
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, value),
  });
  const { DebugCombatSystem } = await load('./src/systems/combat/DebugCombatSystem.ts');
  const shown = { machineGun: true, laser: true, flame: true, salvo: true, wire: true };
  const piece = (key) => ({
    setVisible(on) { shown[key] = on; },
  });
  const paint = DebugCombatSystem.prototype.paintHiddenPurchases;
  const combat = {
    tank: { isDead: false },
    purchases: {
      machineGun: piece('machineGun'),
      laser: piece('laser'),
      flame: piece('flame'),
      salvo: piece('salvo'),
      wire: piece('wire'),
    },
  };
  paint.call(combat);
  assert.deepEqual(shown, { machineGun: true, laser: true, flame: true, salvo: true, wire: true });
  combat.tank.isDead = true;
  for (const key of Object.keys(shown)) shown[key] = false;
  paint.call(combat);
  assert.deepEqual(shown, { machineGun: false, laser: false, flame: false, salvo: false, wire: true });
});

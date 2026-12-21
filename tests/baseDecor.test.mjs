// Проверяем рисунок по командам холста без запуска клиента.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { createBaseDecor } = await load('./src/gfx/baseDecor.ts');
const { WavePurchases } = await load('./src/shops/wave/WavePurchases.ts');
const { CombatSystem } = await load('./src/systems/combat/CombatSystem.ts');

function position(gear) {
  const frames = [];
  const strokes = [];
  const ctx = { clearRect() { strokes.length = 0; } };
  for (const name of ['fillRect', 'beginPath', 'moveTo', 'bezierCurveTo', 'stroke', 'save', 'restore', 'translate', 'rotate']) {
    ctx[name] = (...args) => strokes.push([name, ...args, ctx.fillStyle, ctx.strokeStyle]);
  }
  const textures = new Map();
  const scene = {
    textures: {
      createCanvas(key) {
        assert.equal(textures.has(key), false);
        textures.set(key, true);
        return { key, getContext: () => ctx, refresh: () => frames.push([...strokes]) };
      },
      remove(key) { assert.ok(textures.delete(key)); },
    },
    add: { image: () => ({ setOrigin() { return this; }, setDepth(z) { assert.ok(z < 0); } }) },
  };
  return { scene, frames, base: createBaseDecor(scene, false, gear) };
}

test('покупки добавляют детали по одной, порядок установки и улучшения не меняют рисунок', () => {
  const gear = new WavePurchases();
  const { frames, base, scene } = position(gear);
  base.restore(0);
  assert.deepEqual(frames[0], []);
  const keys = ['wire', 'machineGun', 'laser', 'salvo', 'flame'];
  for (const key of keys) {
    gear[key] = {};
    base.sync();
    assert.ok(frames.at(-1).length > frames.at(-2).length);
  }
  gear.mgDamageLevel++;
  gear.fireRateLevel++;
  base.sync();
  assert.equal(frames.length, 6);
  base.shot();
  const before = frames.at(-1);
  base.ruin();
  assert.notDeepEqual(frames.at(-1), before);
  base.shot();
  assert.equal(base.capture(), 1);
  base.destroy();
  assert.equal(createBaseDecor(scene, true, gear), undefined);
  const fresh = new WavePurchases();
  const next = createBaseDecor(scene, false, fresh);
  assert.equal(next.capture(), 0);
  next.sync();
  assert.deepEqual(frames.at(-1), []);
  for (const key of keys.reverse()) fresh[key] = {};
  next.restore(1);
  assert.deepEqual(frames.at(-1), before);
  next.destroy();
});

test('гильза остаётся только после выстрела танка, после восьмой холст не обновляется', () => {
  const { base, frames } = position(new WavePurchases());
  let ready = false;
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    purchases: {}, bonuses: {}, tank: { tryFire: () => ready ? { x: 0, y: 0, angle: 0 } : null },
    fireShell() {}, effects: { tankShot: { play() {} } }, callbacks: { onTankShot: base.shot },
  });
  combat.shoot();
  assert.equal(base.capture(), 0);
  ready = true;
  for (let i = 1; i <= 10; i++) {
    combat.shoot();
    assert.equal(base.capture(), Math.min(i, 8));
    assert.equal(frames.at(-1).filter(([op]) => op === 'translate').length, Math.min(i, 8));
  }
  assert.equal(frames.length, 8);
  base.destroy();
});

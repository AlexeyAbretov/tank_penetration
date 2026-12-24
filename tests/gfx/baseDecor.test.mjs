// Проверяем рисунок по командам холста без запуска клиента.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { createBaseDecor } = await load('./src/gfx/baseDecor.ts');
const { WavePurchases } = await load('./src/shops/wave/WavePurchases.ts');
const { CombatSystem } = await load('./src/systems/combat/CombatSystem.ts');

function position(gear) {
  const frames = [];
  const strokes = [];
  const ctx = { clearRect() { strokes.length = 0; ctx.strokeStyle = undefined; } };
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
  const start = frames[0];
  const stakes = start.filter((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#69492e');
  assert.ok(stakes.length > 0);
  assert.ok(stakes.every(([, x]) => x >= 170 && x <= 232));
  const keys = ['wire', 'machineGun', 'laser', 'salvo', 'flame'];
  for (const key of keys) {
    gear[key] = {};
    base.sync();
    assert.notDeepEqual(frames.at(-1), frames.at(-2));
  }
  assert.equal(frames[1].some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#69492e'), false);
  assert.ok(frames[1].some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#76603866'));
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
  assert.deepEqual(frames.at(-1), start);
  for (const key of keys.reverse()) fresh[key] = {};
  next.restore(1);
  assert.deepEqual(frames.at(-1), before);
  next.destroy();
});

test('после поражения у каждой машины свой рваный след сажи', () => {
  const colors = new Set(['#1a1614d4', '#211c19b8', '#2a2420a0']);
  function scorchOf(frames, before) {
    return frames.at(-1).filter((stroke) => stroke[0] === 'fillRect' && !before.has(stroke.join())
      && colors.has(stroke[5]));
  }
  function band(list, top, bottom) {
    return list.filter(([, , y]) => y >= top && y < bottom);
  }
  function signature(list) {
    const minX = Math.min(...list.map(([, x]) => x));
    const minY = Math.min(...list.map(([, , y]) => y));
    return list.map(([, x, y]) => `${x - minX},${y - minY}`).sort().join(';');
  }
  const gear = new WavePurchases();
  gear.flame = {};
  gear.laser = {};
  gear.salvo = {};
  const { frames, base } = position(gear);
  base.sync();
  const before = new Set(frames.at(-1).map((stroke) => stroke.join()));
  base.ruin();
  const scorch = scorchOf(frames, before);
  assert.ok(scorch.every(([, , , w, h]) => w === 2 && h === 2));
  const painted = new Set(scorch.map(([, x, y]) => `${x},${y}`));
  const filled = (x, y) => painted.has(`${x - x % 2},${y - y % 2}`);
  const marks = {
    salvo: band(scorch, 150, 250),
    flame: band(scorch, 280, 360),
    tank: band(scorch, 390, 450),
    laser: band(scorch, 520, 600),
  };
  const prints = Object.values(marks).map(signature);
  assert.equal(new Set(prints).size, 4);
  for (const list of Object.values(marks)) {
    const width = Math.max(...list.map(([, x]) => x)) - Math.min(...list.map(([, x]) => x)) + 2;
    const height = Math.max(...list.map(([, , y]) => y)) - Math.min(...list.map(([, , y]) => y)) + 2;
    assert.ok(width > height * 1.4);
  }
  for (const [x, y] of [[28, 174], [142, 170], [90, 308], [48, 324], [88, 418], [148, 414],
    [90, 548], [38, 568]]) {
    assert.equal(filled(x, y), true);
  }
  assert.equal(filled(84, 192), false);
  assert.equal(filled(20, 80), false);
  const tankOnly = new WavePurchases();
  const lone = position(tankOnly);
  lone.base.sync();
  const loneBefore = new Set(lone.frames.at(-1).map((stroke) => stroke.join()));
  lone.base.ruin();
  const loneScorch = scorchOf(lone.frames, loneBefore);
  assert.ok(loneScorch.length > 80);
  assert.equal(band(loneScorch, 150, 250).length, 0);
  assert.equal(band(loneScorch, 280, 360).length, 0);
  assert.equal(band(loneScorch, 520, 600).length, 0);
  assert.ok(band(loneScorch, 390, 450).length > 80);
  base.destroy();
  lone.base.destroy();
});

test('лагерный хлам уходит с площадки вместе с покупкой своей машины', () => {
  function has(frame, color, top, bottom) {
    return frame.some((stroke) => stroke[0] === 'fillRect' && stroke[5] === color
      && stroke[2] >= top && stroke[2] < bottom);
  }
  const gear = new WavePurchases();
  const { frames, base } = position(gear);
  const start = frames[0];
  assert.equal(has(start, '#7a5430', 118, 150), true);
  assert.equal(has(start, '#c4a15a', 250, 270), true);
  assert.equal(has(start, '#7a5430', 428, 450), true);
  assert.equal(has(start, '#6a5a40', 536, 556), true);
  gear.salvo = {};
  base.sync();
  assert.equal(has(frames.at(-1), '#7a5430', 118, 150), false);
  assert.ok(frames.at(-1).some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#6c533d80'));
  assert.equal(has(frames.at(-1), '#c4a15a', 250, 270), true);
  gear.flame = {};
  base.sync();
  assert.equal(has(frames.at(-1), '#c4a15a', 250, 270), false);
  assert.ok(frames.at(-1).some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#ceab72'));
  gear.machineGun = {};
  base.sync();
  assert.equal(has(frames.at(-1), '#7a5430', 428, 450), false);
  assert.ok(frames.at(-1).some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#757340'));
  gear.laser = {};
  base.sync();
  assert.equal(has(frames.at(-1), '#6a5a40', 536, 556), false);
  assert.ok(frames.at(-1).some((stroke) => stroke[0] === 'fillRect' && stroke[5] === '#727667'));
  base.destroy();
});

test('верх примятой травы у колючки не срезан ровной линией', () => {
  const gear = new WavePurchases();
  gear.wire = {};
  const { frames, base } = position(gear);
  const grass = frames.at(-1).filter((stroke) => stroke[0] === 'fillRect'
    && (stroke[5] === '#76603866' || stroke[5] === '#4d432e66' || stroke[5] === '#ae905455'));
  assert.ok(grass.length > 0);
  const tops = new Map();
  for (const [, x, y, w] of grass) {
    for (let px = x; px < x + w; px++) {
      tops.set(px, Math.min(tops.get(px) ?? y, y));
    }
  }
  // Середина полосы: боковая кромка уже рваная, ровный срез виден внутри.
  const edge = [];
  for (let px = 190; px <= 220; px++) {
    assert.ok(tops.has(px));
    edge.push(tops.get(px));
  }
  assert.ok(new Set(edge).size > 1);
  assert.ok(Math.max(...edge) - Math.min(...edge) >= 6);
  base.destroy();
});

test('гильза остаётся только после выстрела танка, после восьмой холст не обновляется', () => {
  const { base, frames } = position(new WavePurchases());
  let ready = false;
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    purchases: {}, bonuses: {}, tank: { tryFire: () => ready ? { x: 0, y: 0, angle: 0 } : null },
    effects: { tankShot: { play() {} } }, callbacks: { onTankShot: base.shot },
  });
  combat.shell = {
    shoot() {
      if (combat.tank.tryFire()) {
        combat.callbacks.onTankShot();
      }
    },
  };
  combat.shoot();
  assert.equal(base.capture(), 0);
  ready = true;
  for (let i = 1; i <= 10; i++) {
    combat.shoot();
    assert.equal(base.capture(), Math.min(i, 8));
    assert.equal(frames.at(-1).filter(([op]) => op === 'translate').length, Math.min(i, 8));
  }
  assert.equal(frames.length, 9);
  base.destroy();
});

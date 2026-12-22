// Следы партии проверяем отдельно от кадров взрыва и огня.
import assert from 'node:assert/strict';
import { EventEmitter } from 'node:events';
import test from 'node:test';
import { load } from '../load.mjs';

const { GAME, GroundDamage, readGround, createGroundMarks } = await load('./tests/gameFixture.mjs');
const { FlameCombat } = await load('./src/systems/combat/FlameCombat.ts');

test('вытаптывание независимо от старого грунта и гари, все три уровня ограничены', () => {
  const painted = [];
  const ground = new GroundDamage((...args) => painted.push(args));
  // В прежней записи столбец 1, строка 2, грунт 2 и гарь 1.
  const legacy = 82 * 16 + 6;
  ground.restore(readGround([legacy]));
  assert.deepEqual(painted.pop(), [8, 16, 2, 1, 0]);
  assert.deepEqual(ground.capture(), [legacy]);
  ground.trample(-1, 20);
  ground.trample(8, GAME.bannerY);
  for (let i = 0; i < 10; i++) ground.trample(12, 20);
  assert.deepEqual(painted, [1, 2, 3].map(wear => [8, 16, 2, 1, wear]));
  for (let i = 0; i < 4; i++) {
    ground.stamp('shell', 12, 20);
    ground.stamp('fire', 12, 20);
  }
  const saved = ground.capture();
  const restored = [];
  new GroundDamage((...args) => restored.push(args)).restore(readGround([legacy, ...saved]));
  assert.deepEqual(restored.filter(([x, y]) => x === 8 && y === 16), [[8, 16, 3, 3, 3]]);
});

test('узкая колея шириной 8 пикселей при всех смещениях относительно сетки', t => {
  for (const size of [8, 16]) {
    const widths = [];
    const bytes = [];
    for (let offset = 0; offset < 16; offset++) {
      const top = 240 + offset;
      const ground = new GroundDamage(() => {});
      // Прототип берёт ячейки по центру, как при разрыве снаряда.
      for (let y = size / 2; y < GAME.bannerY; y += size) {
        if (y < top || y >= top + 8) continue;
        for (let x = 256 + size / 2; x < 1280; x += size) ground.trample(x, y);
      }
      const saved = ground.capture();
      widths.push(saved.length * size * size / 1024);
      if (saved.length) bytes.push(Buffer.byteLength(JSON.stringify(saved)));
    }
    assert.deepEqual(widths, size === 8 ? Array(16).fill(8) : [0, ...Array(8).fill(16), ...Array(7).fill(0)]);
    t.diagnostic(`Шаг ${size}, видимая колея в текущей кодировке: ${Math.max(...bytes)} байт`);
  }
});

test('границы, насыщение и восстановление скрытого правого края', t => {
  const width = GAME.width;
  t.after(() => { GAME.width = width; });
  const painted = [];
  const ground = new GroundDamage((...args) => painted.push(args));
  for (const [x, y] of [[-1, 20], [width, 20], [1, -1], [50, GAME.bannerY], [NaN, 0]]) {
    assert.equal(ground.stamp('shell', x, y), false);
  }
  assert.deepEqual(ground.capture(), []);
  GAME.width = 1680;
  const hit = () => {
    ground.stamp('shell', 1500, 300);
    ground.stamp('fire', 1500, 300);
  };
  hit(); hit(); hit();
  assert.ok(painted.some(([x, y, a, b]) => x === 1496 && y === 296 && a === 3 && b === 3));
  const saved = ground.capture();
  painted.length = 0;
  for (let i = 0; i < 10000; i++) hit();
  assert.deepEqual(painted, []);
  assert.deepEqual(ground.capture(), saved);
  GAME.width = width;
  const restored = new GroundDamage((...args) => painted.push(args));
  restored.restore(readGround([...saved, ...saved, -1, 0, 1.1, 2 ** 40, '1', null]));
  assert.deepEqual(restored.capture(), saved);
  assert.ok(painted.every(([x]) => x > width));
  GAME.width = 1680;
  assert.equal(restored.stamp('shell', 1500, 300), true);
  assert.deepEqual(restored.capture(), saved);
});

test('след снаряда шире при большем радиусе взрыва', () => {
  const near = [];
  const far = [];
  new GroundDamage((...args) => near.push(args)).stamp('shell', 256, 200, 10);
  new GroundDamage((...args) => far.push(args)).stamp('shell', 256, 200, 32);
  assert.equal(near.some(([x, y]) => x === 272 && y === 200), false);
  assert.equal(far.some(([x, y]) => x === 272 && y === 200), true);
});

test('новый костёр оставляет гарь один раз, восстановление стены её не усиливает', () => {
  const marks = [];
  const impacts = [];
  const sprite = {
    setOrigin() { return this; }, setDepth() { return this; }, play() {}, destroy() {},
    setScale() {}, removeAll() {},
  };
  const scene = {
    add: { sprite: () => sprite, container: () => sprite },
    anims: { exists: () => true },
    textures: { exists: key => key === 'flame-patch', get: () => ({ setFilter() {} }) },
  };
  const flameWall = new FlameCombat(
    scene,
    { getChildren: () => [] },
    { flameDamageLevel: 0 },
    { flameDamage: 0 },
    { ignite() {}, isBurning: () => false, tick: () => [] },
    { markGround: (...args) => marks.push(args), onFieldImpact: hit => impacts.push(hit) },
    () => {},
    () => true,
  );
  const flame = { setAim() {}, muzzle: () => ({ x: 120, y: 300 }) };
  flameWall.dropFires(flame, { placed: 0, from: 0, to: 1 }, 0);
  const saved = flameWall.capture();
  assert.deepEqual(marks, [['fire', 440, 300]]);
  flameWall.restore(saved);
  assert.deepEqual(flameWall.capture(), saved);
  assert.equal(marks.length, 1);
  assert.deepEqual(impacts.map(hit => hit.kind), ['fire']);
});

test('пятно после воронки срезает прямые углы крайних ячеек', () => {
  const events = new EventEmitter();
  const pixels = new Set();
  const scene = {
    events,
    textures: {
      createCanvas(key) {
        const left = Number(key.slice(7));
        const ctx = {
          clearRect(x, y, w, h) {
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) pixels.delete(`${left + x + dx},${y + dy}`);
            }
          },
          fillRect(x, y, w, h) {
            for (let dy = 0; dy < h; dy++) {
              for (let dx = 0; dx < w; dx++) pixels.add(`${left + x + dx},${y + dy}`);
            }
          },
        };
        return { key, getContext: () => ctx, refresh() {} };
      },
      remove() {},
    },
    add: { image: (x, y) => ({
      x, y, setOrigin() { return this; }, setDepth() { return this; },
      setScale() { return this; }, destroy() {},
    }) },
    tweens: { add() {}, killTweensOf() {} },
  };
  const marks = createGroundMarks(scene, false);
  marks.mark('shell', 256, 200);
  events.emit('postupdate');
  // Верхний левый угол крайней ячейки раньше заливался зерном целиком.
  assert.equal(pixels.has('240,184'), false);
  assert.equal(pixels.has('224,192'), false);
  assert.ok(pixels.has('260,200'));
  marks.destroy();
});

test('свежая чаша сменяется грунтом, повтор не копит изображения и текстуры', () => {
  const events = new EventEmitter();
  let refreshes = 0;
  const textures = new Set();
  const pending = new Map();
  const scene = {
    events,
    textures: {
      createCanvas(key) {
        assert.ok(!textures.has(key));
        textures.add(key);
        const ctx = { clearRect() {}, fillRect() {} };
        return { key, getContext: () => ctx, refresh() { refreshes++; } };
      },
      remove: key => textures.delete(key),
    },
    add: { image: (x, y) => ({
      x, y, setOrigin() { return this; }, setDepth() { return this; },
      setScale() { return this; }, destroy() { pending.delete(this); },
    }) },
    tweens: {
      add: tween => pending.set(tween.targets, tween.onComplete),
      killTweensOf: image => pending.delete(image),
    },
  };
  for (let run = 0; run < 5; run++) {
    refreshes = 0;
    assert.equal(createGroundMarks(scene, true), undefined);
    const marks = createGroundMarks(scene, false);
    assert.deepEqual(marks.capture(), []);
    for (let i = 0; i < 50; i++) marks.mark('shell', 256, 200);
    assert.equal(pending.size, 1);
    assert.equal(textures.size, 2);
    const saved = marks.capture();
    assert.ok(saved.length > 0);
    events.emit('postupdate');
    assert.equal(refreshes, 2);
    marks.mark('shell', 256, 200);
    events.emit('postupdate');
    assert.equal(refreshes, 2);
    for (const complete of pending.values()) complete();
    assert.equal(pending.size, 0);
    assert.deepEqual(marks.capture(), saved);
    for (let i = 0; i < 30; i++) marks.mark('shell', 40 + i * 40, 300);
    assert.equal(pending.size, 16);
    events.emit('postupdate');
    assert.equal(refreshes, 7);
    marks.mark('fire', 320, 350);
    marks.destroy();
    events.emit('postupdate');
    assert.equal(refreshes, 7);
    assert.equal(events.listenerCount('postupdate'), 0);
    pending.clear(); // На остановке сцены Phaser снимает оставшиеся твины.
    assert.equal(textures.size, 0);
  }
});

// Следы партии проверяем отдельно от кадров взрыва и огня.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { GAME, GroundDamage, readGround, createGroundMarks, CombatSystem } = await load('./tests/gameFixture.mjs');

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

test('новый костёр оставляет гарь один раз, восстановление стены её не усиливает', () => {
  const marks = [];
  const sprite = {
    setOrigin() { return this; }, setDepth() { return this; }, play() {}, destroy() {},
    setScale() {}, removeAll() {},
  };
  const combat = Object.assign(Object.create(CombatSystem.prototype), {
    callbacks: { markGround: (...args) => marks.push(args) },
    scene: {
      add: { sprite: () => sprite, container: () => sprite },
      anims: { exists: () => true },
      textures: { exists: key => key === 'flame-patch', get: () => ({ setFilter() {} }) },
    },
  });
  const flame = { setAim() {}, muzzle: () => ({ x: 120, y: 300 }) };
  combat.dropFires(flame, { placed: 0, from: 0, to: 1 }, 0);
  const saved = combat.captureFlameWall();
  assert.deepEqual(marks, [['fire', 440, 300]]);
  combat.restoreFlameWall(saved);
  assert.deepEqual(combat.captureFlameWall(), saved);
  assert.equal(marks.length, 1);
});

test('свежая чаша сменяется грунтом, повтор не копит изображения и текстуры', () => {
  const textures = new Set();
  const pending = new Map();
  const scene = {
    textures: {
      createCanvas(key) {
        assert.ok(!textures.has(key));
        textures.add(key);
        const ctx = { clearRect() {}, fillRect() {} };
        return { key, getContext: () => ctx, refresh() {} };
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
  for (let run = 0; run < 2; run++) {
    assert.equal(createGroundMarks(scene, true), undefined);
    const marks = createGroundMarks(scene, false);
    assert.deepEqual(marks.capture(), []);
    for (let i = 0; i < 50; i++) marks.mark('shell', 256, 200);
    assert.equal(pending.size, 1);
    assert.equal(textures.size, 2);
    const saved = marks.capture();
    for (const complete of pending.values()) complete();
    assert.equal(pending.size, 0);
    assert.deepEqual(marks.capture(), saved);
    marks.destroy();
    assert.equal(textures.size, 0);
  }
});

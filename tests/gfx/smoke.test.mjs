// Первый эффект рисует клуб дыма, остальные используют его со своими настройками.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { exhaustAt, trailAt, BurnEffect, wreckSmokeAt, Tank, Rocket, RocketInfantry } =
  await load('./tests/gameFixture.mjs');

function smokeScene(initialKeys = []) {
  const keys = new Set(initialKeys);
  const particles = [];
  const images = [];
  const add = {
    graphics() {
      const circles = [];
      return {
        fillStyle(color, alpha) { this.style = [color, alpha]; },
        fillCircle(x, y, radius) { circles.push([x, y, radius, ...this.style]); },
        fillTriangle() {}, fillRoundedRect() {}, fillRect() {}, destroy() {},
        generateTexture(key, width, height) {
          assert.ok(!keys.has(key), key);
          keys.add(key);
          if (key === 'smoke-puff') {
            assert.deepEqual([width, height], [32, 32]);
            assert.deepEqual(circles, [
              [16, 16, 15, 0xffffff, 0.18],
              [16, 16, 9, 0xffffff, 0.4],
              [16, 16, 4, 0xffffff, 0.75],
            ]);
          }
        },
      };
    },
    particles(x, y, key, config) {
      assert.equal(key, 'smoke-puff');
      assert.ok(keys.has(key));
      return { setDepth(depth) { particles.push([depth, config.lifespan.max]); } };
    },
    image(x, y, key) {
      images.push(key);
      return {
        setDepth() { return this; }, setOrigin() { return this; },
        setRotation() {}, setBlendMode() {}, setScale() {}, setAlpha() {}, setTint() {},
      };
    },
  };
  return { add, textures: { exists: key => keys.has(key) }, tweens: { add() {} }, particles, images };
}

test('прогрев готовой ракеты добавляет недостающий дым', () => {
  const scene = smokeScene(['enemy-rocket']);
  Rocket.ensureTextures(scene);
  assert.ok(scene.textures.exists('smoke-puff'));
});

test('каждый эффект может первым создать дым в своём менеджере текстур', () => {
  const effects = [
    scene => exhaustAt(scene, 0, 0),
    scene => trailAt(scene),
    scene => new BurnEffect(scene, { x: 0, y: 0 }),
    scene => wreckSmokeAt(scene, 0, 0),
    scene => Tank.smokeAt(scene, 0, 0),
    scene => Rocket.ensureTextures(scene),
    scene => RocketInfantry.playBackblast(scene, 0, 0, 0, 1, 'flash'),
  ];
  for (const first of effects) {
    const scene = smokeScene();
    first(scene);
    assert.ok(scene.textures.exists('smoke-puff'));
    scene.particles.length = scene.images.length = 0;
    for (const effect of effects) effect({ ...scene });
    assert.deepEqual(scene.particles, [[26, 1600], [13, 720], [15, 1400], [12, 1700], [30, 2400]]);
    assert.deepEqual(scene.images, [...Array(5).fill('smoke-puff'), 'flash']);
  }
});

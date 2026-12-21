// Радиус взрыва снаряда, потолки уровней и масштаб вспышки без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { Tank } = await load('./tests/gameFixture.mjs');

test('радиус взрыва растёт шагом 2 от базы 32 и останавливается на 110', () => {
  assert.equal(Tank.blastRadiusFor(0), 32);
  assert.equal(Tank.blastRadiusFor(1), 34);
  assert.equal(Tank.blastRadiusFor(12), 56);
  assert.equal(Tank.blastRadiusFor(39), 110);
  assert.equal(Tank.blastRadiusFor(40), 110);
  assert.equal(Tank.maxShopBlastLevel(0), 39);
  assert.equal(Tank.maxShopBlastLevel(24), 15);
  assert.equal(Tank.maxProgressBlastLevel, 24);
});

test('вспышка и искры держат стартовый размер при радиусе 32 и растут вместе с кругом', () => {
  assert.equal(Tank.blastFlashScale(32), 64 / 48);
  assert.equal(Tank.blastFlashScale(110), 220 / 48);
  assert.equal(Tank.blastFlashScale(0), 0.55);
  assert.equal(Tank.blastSparkScale(32), 1);
  assert.equal(Tank.blastSparkScale(64), 2);
  assert.equal(Tank.blastSparkScale(0), 1);
});

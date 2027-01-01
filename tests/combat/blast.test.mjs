// Радиус взрыва снаряда, потолки уровней и масштаб вспышки без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const {
  Tank,
  blastRadiusFor,
  maxProgressBlastLevel,
  maxShopBlastLevel,
} = await load('./tests/gameFixture.mjs');

test('радиус взрыва растёт шагом 2 от базы 10 и останавливается на 64', () => {
  assert.equal(blastRadiusFor(0), 10);
  assert.equal(blastRadiusFor(1), 12);
  assert.equal(blastRadiusFor(13), 36);
  assert.equal(blastRadiusFor(27), 64);
  assert.equal(blastRadiusFor(28), 64);
  assert.equal(maxShopBlastLevel(0), 27);
  assert.equal(maxShopBlastLevel(16), 11);
  assert.equal(maxProgressBlastLevel, 16);
});

test('вспышка и искры держат стартовый размер при радиусе 10 и растут вместе с кругом', () => {
  assert.equal(Tank.blastFlashScale(10), 20 / 48);
  assert.equal(Tank.blastFlashScale(64), 128 / 48);
  assert.equal(Tank.blastFlashScale(0), 0.55);
  assert.equal(Tank.blastSparkScale(10), 1);
  assert.equal(Tank.blastSparkScale(20), 2);
  assert.equal(Tank.blastSparkScale(0), 1);
});

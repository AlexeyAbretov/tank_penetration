// База пули стрелка и прибавка каждых десяти волн без запуска игры.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { GunnerInfantry, difficultyDamage, setDifficulty } = await load('./tests/gameFixture.mjs');

class Item extends EventEmitter {
  visible = true;
  active = true;
  setOrigin() { return this; }
  setDepth() { return this; }
  setScale() { return this; }
  setSize() { return this; }
  setOffset() { return this; }
  setVisible() { return this; }
  setAlpha() { return this; }
  setPosition() { return this; }
  setRotation() { return this; }
  destroy() { this.active = false; }
  fillStyle() { return this; }
  fillRoundedRect() { return this; }
  fillRect() { return this; }
  fillTriangle() { return this; }
  fillCircle() { return this; }
  generateTexture() {}
}

function gunner(wave) {
  const body = {
    setAllowGravity() {},
    setSize() {},
    setOffset() {},
    setImmovable() {},
  };
  const scene = {
    textures: { exists: () => false },
    anims: { exists: () => false, remove() {}, create() {} },
    tweens: { killTweensOf() {} },
    add: {
      existing() {},
      rectangle: () => new Item(),
      image: () => new Item(),
      graphics: () => new Item(),
    },
    physics: { add: { existing(unit) { unit.body = body; } } },
  };
  const unit = new GunnerInfantry(scene, 900, 360, 1, { add() {} }, { x: 80, y: 360 });
  unit.setDamageWave(wave);
  return unit;
}

test('пуля стрелка берёт базу 2 и прибавляет 1 каждые 10 волн', () => {
  setDifficulty('normal');
  assert.equal(gunner(3).shotHit(), 2);
  assert.equal(gunner(9).shotHit(), 2);
  assert.equal(gunner(10).shotHit(), 3);
  assert.equal(gunner(41).shotHit(), 6);
  assert.equal(GunnerInfantry.burstFor(19), 1);
  assert.equal(GunnerInfantry.burstFor(20), 2);
  assert.equal(GunnerInfantry.burstFor(41), 3);
});

test('новичок оставляет пуле дебюта 1,2', () => {
  setDifficulty('rookie');
  try {
    assert.equal(difficultyDamage(gunner(3).shotHit()), 1.2);
  } finally {
    setDifficulty('normal');
  }
});

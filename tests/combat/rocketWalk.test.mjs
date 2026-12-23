// На переходе шаг ракетчика идёт дальше, а не сбрасывается на первый кадр каждый тик.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { RocketInfantry } = await load('./tests/gameFixture.mjs');
const { setDifficulty } = await load('./src/difficulty.ts');

class Item extends EventEmitter {
  visible = true;
  active = true;
  setPosition() { return this; }
  setOrigin() { return this; }
  setDepth() { return this; }
  setScale() { return this; }
  setSize() { return this; }
  setVisible() { return this; }
}
for (const method of ['setAlpha', 'setTexture']) {
  Item.prototype[method] = function () { return this; };
}

function rocket() {
  const body = {
    enable: true,
    velocity: { x: 0, y: 0 },
    setAllowGravity() {},
    setSize() {},
    setOffset() {},
    setImmovable() {},
    stop() { this.velocity.x = 0; this.velocity.y = 0; },
    setVelocity(x, y) { this.velocity = { x, y }; },
  };
  const scene = {
    registry: { get: () => 1 },
    tweens: { killTweensOf() {}, add() {} },
    add: {
      existing() {},
      image: () => new Item(),
      rectangle: () => new Item(),
    },
    physics: { add: { existing(unit) { unit.body = body; } } },
  };
  const unit = new RocketInfantry(scene, 960, 300, 2, { add() {} }, { x: 80, y: 300 });
  unit.anims = {
    isPlaying: false,
    timeScale: 1,
    stop() { this.isPlaying = false; },
  };
  const played = [];
  unit.play = (key) => {
    played.push(key);
    unit.anims.isPlaying = true;
    unit.texture.key = 'rocketman-1';
  };
  return { unit, played };
}

test('переход продолжает шаг и не возвращает первый кадр', () => {
  setDifficulty('normal');
  const { unit, played } = rocket();
  unit.texture.key = 'rocketman-aim';
  unit.anims.isPlaying = false;
  unit.fireCooldown = 2000;
  unit.takePost({ x: 960, y: 220 });
  assert.deepEqual(played, ['rocketman-walk']);
  unit.act(16);
  unit.act(16);
  assert.deepEqual(played, ['rocketman-walk']);
  assert.equal(unit.texture.key, 'rocketman-1');
});

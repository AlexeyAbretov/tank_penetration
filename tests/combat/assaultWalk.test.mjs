// Шаг штурмовика по высоте: сложность, мясорубка и сохранение точки.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

globalThis.window = { location: { search: '' } };
const { AssaultInfantry, setDifficulty } = await load('./tests/gameFixture.mjs');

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

function assault(wave = 3) {
  const body = {
    enable: true,
    velocity: { x: -40, y: 0 },
    setAllowGravity() {},
    setSize() {},
    setOffset() {},
    setImmovable() {},
    stop() { this.velocity.x = 0; this.velocity.y = 0; },
    setVelocity(x, y) { this.velocity = { x, y }; },
    setVelocityX(x) { this.velocity.x = x; },
    setVelocityY(y) { this.velocity.y = y; },
  };
  const scene = {
    registry: { get: () => 1 },
    tweens: { killTweensOf() {}, add() {} },
    add: {
      existing() {},
      rectangle: () => new Item(),
    },
    physics: { add: { existing(unit) { unit.body = body; } } },
  };
  const unit = new AssaultInfantry(scene, 640, 360, 3);
  unit.setPaceWave(wave);
  unit.anims = {
    isPlaying: true,
    timeScale: 1,
    stop() { this.isPlaying = false; },
  };
  return { unit, body };
}

test('новичок и мясорубка высоту не меняют', () => {
  setDifficulty('rookie');
  const rookie = assault(3).unit;
  assert.equal(rookie.scatterMode, 'off');
  setDifficulty('nightmare');
  const packed = assault(5).unit;
  packed.setCrowd(true);
  assert.equal(packed.scatterMode, 'off');
});

test('стандарт отходит на каждой волне, ветеран ещё держит зазор', () => {
  setDifficulty('normal');
  assert.equal(assault(1).unit.scatterMode, 'blast');
  assert.equal(assault(2).unit.scatterMode, 'blast');
  setDifficulty('sandbox');
  assert.equal(assault(4).unit.scatterMode, 'blast');
  setDifficulty('veteran');
  assert.equal(assault(2).unit.scatterMode, 'full');
});

test('шаг в сторону сохраняет ход влево и пишет точку', () => {
  setDifficulty('veteran');
  const { unit, body } = assault(4);
  unit.march();
  unit.takeLane(300);
  assert.equal(unit.shifting, true);
  assert.ok(body.velocity.x < 0);
  assert.ok(body.velocity.y < 0);
  assert.deepEqual(unit.stanceSave(), { postY: 300 });
  const loaded = assault(4).unit;
  loaded.march();
  loaded.restoreStance({ postY: 300 });
  assert.equal(loaded.shifting, true);
  assert.deepEqual(loaded.stanceSave(), { postY: 300 });
});

// Жизнь горящих целей и очистка огня с дымом без запуска Phaser.
import assert from 'node:assert/strict';
import { resolve } from 'node:path';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { runnerImport } from 'vite';

const { module: { BurnSystem } } = await runnerImport('./src/systems/combat/BurnSystem.ts', {
  configFile: false,
  resolve: { alias: { phaser: resolve('tests/phaserStub.mjs') } },
});

function sceneWithFire() {
  const effects = new Set();
  function addEffect() {
    const effect = {
      setOrigin() { return this; },
      setDepth() { return this; },
      play() {}, setPosition() {}, setRotation() {}, setScale() {},
      destroy() { assert.ok(effects.delete(this)); },
    };
    effects.add(effect);
    return effect;
  }
  return {
    events: new EventEmitter(),
    textures: { exists: () => true, get: () => ({ setFilter() {} }) },
    anims: { exists: () => true },
    add: { sprite: addEffect, particles: addEffect },
    effects,
  };
}

function target() {
  return {
    active: true, x: 50, y: 100, displayHeight: 40,
    texture: { key: 'soldier', getSourceImage: () => null },
    frame: { name: 0 },
  };
}

test('каждый выход из той же сцены освобождает цели, огонь, дым и подписку', () => {
  const scene = sceneWithFire();
  for (let run = 0; run < 3; run++) {
    const burns = new BurnSystem(scene);
    const unit = target();
    burns.ignite(unit);
    burns.ignite({ ...target(), flameSeat: 'hood' });
    assert.equal(scene.effects.size, 9);
    assert.equal(scene.events.listenerCount('shutdown'), 1);
    scene.events.emit('shutdown');
    assert.equal(scene.events.listenerCount('shutdown'), 0);
    assert.equal(scene.effects.size, 0);
    assert.equal(burns.isBurning(unit), false);
    assert.deepEqual(burns.tick(2000), []);
  }
});

test('очистка при поражении не затрагивает другую партию и безопасна до shutdown', () => {
  const scene = sceneWithFire();
  const first = new BurnSystem(scene);
  const other = new BurnSystem(sceneWithFire());
  const unit = target();
  first.ignite(target());
  other.ignite(unit);
  first.clear();
  assert.equal(scene.effects.size, 0);
  scene.events.emit('shutdown');
  assert.deepEqual(other.tick(3000), [unit, unit]);
  assert.equal(other.isBurning(unit), false);
});

test('повторный поджог продлевает горение без сброса доли секунды и второго эффекта', () => {
  const scene = sceneWithFire();
  const burns = new BurnSystem(scene);
  const unit = target();
  burns.ignite(unit);
  assert.deepEqual(burns.tick(750), []);
  burns.ignite(unit);
  assert.equal(scene.effects.size, 5);
  assert.deepEqual(burns.tick(250), [unit]);
  assert.deepEqual(burns.tick(1000), [unit]);
  assert.equal(burns.isBurning(unit), true);
  assert.deepEqual(burns.tick(750), []);
  assert.equal(scene.effects.size, 0);
});

test('выбывшая цель гаснет до очередного удара', () => {
  const scene = sceneWithFire();
  const burns = new BurnSystem(scene);
  const unit = target();
  burns.ignite(unit);
  unit.active = false;
  assert.deepEqual(burns.tick(1000), []);
  assert.equal(burns.isBurning(unit), false);
  assert.equal(scene.effects.size, 0);
});

// Пауза магазина очков после взрыва базы без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { PlayerController } = await load('./src/controllers/PlayerController.ts');
const { tankBoom } = await load('./src/gfx/tankBoom.ts');

function sprite() {
  const node = {
    setOrigin() { return node; },
    setTexture() { return node; },
    setDepth() { return node; },
    setScale() { return node; },
    setBlendMode() { return node; },
    setVisible() { return node; },
    setPosition() { return node; },
    play() { return node; },
    once() { return node; },
    destroy() {},
  };
  return node;
}

function container() {
  const node = Object.assign(new EventEmitter(), {
    list: [],
    add(child) {
      const kids = Array.isArray(child) ? child : [child];
      node.list.push(...kids);
      return node;
    },
    setDepth() { return node; },
    setSize() { return node; },
    setVisible() { return node; },
  });
  return node;
}

function defeatScene() {
  const keys = new Set(['tank-hull', 'tank-turret', 'tank-gun', 'tank-wreck', 'tank-boom', 'shell']);
  const timers = [];
  const events = new EventEmitter();
  const scene = {
    events,
    cameras: { main: { shake() {}, flash() {} } },
    tweens: { add() {}, killTweensOf() {} },
    textures: {
      exists: key => keys.has(key),
      get: () => ({ setFilter() {}, get: () => ({ width: 192, height: 192 }) }),
      remove() {},
    },
    anims: {
      exists: () => true,
      remove() {},
      create() {},
      generateFrameNumbers: () => [],
    },
    add: {
      image: () => sprite(),
      sprite: () => sprite(),
      container: () => container(),
      circle: () => sprite(),
      existing() {},
      graphics() {
        return {
          fillStyle() {}, fillEllipse() {}, fillCircle() {}, fillRect() {},
          generateTexture(key) { keys.add(key); },
          destroy() {},
        };
      },
      particles() {
        return { setDepth() {}, destroy() {} };
      },
    },
    time: {
      delayedCall(ms, fn) {
        const timer = {
          ms,
          fn,
          removed: false,
          remove() { this.removed = true; },
        };
        timers.push(timer);
        return timer;
      },
    },
  };
  return { scene, timers, events };
}

function fallenBase() {
  const { scene, timers, events } = defeatScene();
  const opened = [];
  const player = new PlayerController(
    scene,
    { setHp() {}, setMaxHp() {} },
    {
      stopCombat() {},
      clearPlayerCombat() {},
      enemyShots: { clear() {} },
      enemies: { getChildren: () => [] },
    },
    () => opened.push(true),
    { play() {} },
  );
  return { player, timers, opened, events };
}

test('после гибели магазин очков ждёт конец взрыва и паузу', () => {
  const { player, timers, opened } = fallenBase();
  player.damage(player.health);
  assert.equal(player.isGameOver, true);
  assert.equal(opened.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, tankBoom.goneMs + PlayerController.defeatShopDelayMs);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('повторный урон после гибели не ставит второе ожидание магазина', () => {
  const { player, timers, opened } = fallenBase();
  player.damage(player.health);
  player.damage(10);
  assert.equal(timers.length, 1);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('сдача в дебаге тоже ждёт конец взрыва и паузу до магазина очков', () => {
  const { player, timers, opened } = fallenBase();
  player.forfeit();
  assert.equal(player.isGameOver, true);
  assert.equal(player.health, 0);
  assert.equal(opened.length, 0);
  assert.equal(timers.length, 1);
  assert.equal(timers[0].ms, tankBoom.goneMs + PlayerController.defeatShopDelayMs);
  timers[0].fn();
  assert.equal(opened.length, 1);
});

test('остановка сцены снимает ожидание магазина после взрыва', () => {
  const { player, timers, events } = fallenBase();
  player.damage(player.health);
  events.emit('shutdown');
  assert.equal(timers[0].removed, true);
});

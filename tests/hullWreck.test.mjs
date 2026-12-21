// Разбор корпусов базы: хлопки вдоль картинки и остов, который остаётся до ухода со сцены.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from './load.mjs';

const { wreckHull } = await load('./src/gfx/hullWreck.ts');
const { FlameTank } = await load('./src/entities/FlameTank.ts');
const { LaserDefense } = await load('./src/entities/LaserDefense.ts');
const { RocketSalvo } = await load('./src/entities/RocketSalvo.ts');
const { MachineGun } = await load('./src/entities/MachineGun.ts');

function sprite() {
  const node = {
    active: true,
    setOrigin() { return node; },
    setDepth() { return node; },
    setScale() { return node; },
    setRotation() { return node; },
    setBlendMode() { return node; },
    setStrokeStyle() { return node; },
    destroy() { node.active = false; },
  };
  return node;
}

function wreckScene() {
  const frames = new Map();
  const timers = [];
  const bits = [];
  const burns = [];
  const keys = new Set([
    'flame-hull',
    'flame-hull-wreck',
    'flame-turret-wreck',
    'laser-hull-wreck',
    'laser-turret-wreck',
    'rocket-salvo-wreck',
    'tank-mg',
    'spark',
  ]);
  const events = new EventEmitter();
  const texture = {
    firstFrame: '__BASE',
    has: name => frames.has(name),
    add(name, _source, x, y, w, h) {
      frames.set(name, { x, y, w, h });
    },
    getSourceImage: () => ({ width: 72, height: 25 }),
  };
  const scene = {
    events,
    cameras: { main: { shake() { throw new Error('камера уже трясётся от танка'); } } },
    tweens: { add() {} },
    textures: {
      exists: key => keys.has(key),
      get: () => texture,
    },
    add: {
      image(x, y, key, frame) {
        const bit = Object.assign(sprite(), { x, y, key, frame });
        bits.push(bit);
        return bit;
      },
      circle: () => sprite(),
      ellipse: () => sprite(),
      graphics() {
        return {
          fillStyle() {}, fillCircle() {},
          generateTexture(key) { keys.add(key); },
          destroy() {},
        };
      },
      particles(x, y, key, config) {
        const emitter = {
          active: true,
          x, y, key, config,
          setDepth() { return emitter; },
          explode() {},
          destroy() { emitter.active = false; },
          scene: true,
        };
        if (key === 'flame-puff' || key === 'smoke-puff') {
          burns.push(emitter);
        }
        return emitter;
      },
    },
    time: {
      delayedCall(ms, fn) {
        timers.push({ ms, fn });
        return { remove() {} };
      },
    },
  };
  return { scene, timers, bits, burns, frames, events };
}

function hullImage(visible = true) {
  return {
    visible,
    texture: { key: 'flame-hull' },
    width: 168,
    height: 72,
    originX: 0.5,
    originY: 0.5,
    getBounds: () => ({ x: 10, y: 200, width: 168, height: 72, bottom: 272 }),
    getWorldTransformMatrix: () => ({
      a: 1, b: 0, c: 0, d: 1,
      transformPoint(x, y, out) {
        out.x = 94 + x;
        out.y = 236 + y;
        return out;
      },
    }),
  };
}

function flamePieces(visible = true) {
  return [
    { image: hullImage(visible), wreckKey: FlameTank.hullWreckKey },
    { image: hullImage(visible), wreckKey: FlameTank.turretWreckKey },
  ];
}

test('по корпусу идут несколько хлопков штурмовика и остаётся остов', () => {
  const { scene, timers, bits } = wreckScene();
  wreckHull(scene, flamePieces(), 3);
  assert.deepEqual(bits.map(bit => bit.key), [
    FlameTank.hullWreckKey,
    FlameTank.turretWreckKey,
  ]);
  assert.deepEqual(bits.map(bit => [bit.x, bit.y]), [[94, 236], [94, 236]]);
  const blastTimers = timers.filter(timer => timer.ms === 90 || timer.ms === 180);
  assert.equal(blastTimers.length, 2);
  blastTimers.forEach(timer => timer.fn());
});

test('на длинном корпусе три очага, на коротком стволе два', () => {
  const long = wreckScene();
  wreckHull(long.scene, flamePieces(), 3);
  assert.equal(long.burns.filter(burn => burn.key === 'flame-puff').length, 3);
  assert.equal(long.burns.filter(burn => burn.key === 'smoke-puff').length, 3);
  const short = wreckScene();
  const barrel = hullImage();
  barrel.texture = { key: 'tank-mg' };
  barrel.width = 72;
  barrel.height = 25;
  barrel.getBounds = () => ({ x: 20, y: 300, width: 72, height: 25, bottom: 325 });
  wreckHull(short.scene, [{ image: barrel, cuts: MachineGun.wreckCuts[0] }], 2);
  assert.equal(short.burns.filter(burn => burn.key === 'flame-puff').length, 2);
  assert.equal(short.burns.filter(burn => burn.key === 'smoke-puff').length, 2);
});

test('скрытый корпус не рвётся и остова не оставляет', () => {
  const { scene, bits, burns, timers } = wreckScene();
  wreckHull(scene, flamePieces(false), 3);
  assert.equal(bits.length, 0);
  assert.equal(burns.length, 0);
  assert.equal(timers.filter(timer => timer.ms === 90 || timer.ms === 180).length, 0);
});

test('остановка сцены убирает остов корпуса', () => {
  const { scene, bits, burns, events } = wreckScene();
  wreckHull(scene, flamePieces(), 3);
  events.emit('shutdown');
  assert.ok(bits.every(bit => bit.active === false));
  assert.ok(burns.every(burn => burn.active === false));
});

test('машины оставляют готовый остов, пулемёт режет ствол', () => {
  assert.equal(FlameTank.hullWreckKey, 'flame-hull-wreck');
  assert.equal(FlameTank.turretWreckKey, 'flame-turret-wreck');
  assert.equal(LaserDefense.hullWreckKey, 'laser-hull-wreck');
  assert.equal(LaserDefense.turretWreckKey, 'laser-turret-wreck');
  assert.equal(RocketSalvo.wreckKey, 'rocket-salvo-wreck');
  const frame = { w: 72, h: 25 };
  for (const cut of MachineGun.wreckCuts[0]) {
    assert.ok(cut.x >= 0 && cut.y >= 0);
    assert.ok(cut.x + cut.w <= frame.w && cut.y + cut.h <= frame.h);
  }
});

test('пулемёт оставляет куски ствола', () => {
  const { scene, bits } = wreckScene();
  const barrel = hullImage();
  barrel.texture = { key: 'tank-mg' };
  barrel.width = 72;
  barrel.height = 25;
  barrel.getBounds = () => ({ x: 20, y: 300, width: 72, height: 25, bottom: 325 });
  wreckHull(scene, [{ image: barrel, cuts: MachineGun.wreckCuts[0] }], 2);
  assert.deepEqual(bits.map(bit => bit.frame), [
    'hull-0-0-28-25',
    'hull-28-4-44-16',
  ]);
});

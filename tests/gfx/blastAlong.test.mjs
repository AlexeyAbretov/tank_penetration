// Серия хлопков штурмовика по корпусу: разбор базы и гибель тяжёлого танка, дрономатки и БТР.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { blastAlong } = await load('./src/gfx/blastAlong.ts');
const { HeavyTank } = await load('./src/entities/enemies/HeavyTank.ts');
const { Btr } = await load('./src/entities/enemies/Btr.ts');
const { DroneCarrier } = await load('./src/entities/enemies/DroneCarrier.ts');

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

function blastScene() {
  const timers = [];
  const pops = [];
  const keys = new Set(['spark']);
  const scene = {
    cameras: { main: { shake() { throw new Error('серия хлопков камеру не трясёт'); } } },
    tweens: { add() {}, killTweensOf() {} },
    textures: {
      exists: key => keys.has(key),
      get: () => ({ firstFrame: '__BASE' }),
    },
    add: {
      circle(x, y) {
        pops.push({ x, y });
        return sprite();
      },
      ellipse: () => sprite(),
      graphics() {
        return {
          fillStyle() {}, fillCircle() {},
          generateTexture(key) { keys.add(key); },
          destroy() {},
        };
      },
      particles() {
        const emitter = {
          active: true,
          scene: true,
          setDepth() { return emitter; },
          explode() {},
          destroy() { emitter.active = false; },
        };
        return emitter;
      },
    },
    time: {
      paused: false,
      delayedCall(ms, fn) {
        timers.push({ ms, fn });
        return { remove() {} };
      },
    },
    physics: { world: { isPaused: false } },
    registry: { get() { return undefined; } },
  };
  return { scene, timers, pops };
}

function hull(bounds = { x: 10, y: 200, width: 168, height: 72, bottom: 272 }) {
  return {
    visible: true,
    getBounds: () => bounds,
  };
}

test('хлопки садятся случайно по корпусу с паузой между ними', () => {
  const { scene, timers, pops } = blastScene();
  const rolls = [0.1, 0.2, 0.8, 0.7, 0.3, 0.9, 0.6, 0.4];
  const previous = Math.random;
  Math.random = () => rolls.shift() ?? 0.5;
  try {
    blastAlong(scene, hull(), 4);
    const insetX = Math.min(18, 168 * 0.18);
    const insetY = Math.min(10, 72 * 0.18);
    const left = 10 + insetX;
    const right = 10 + 168 - insetX;
    const top = 200 + insetY;
    const low = 272 - insetY;
    const at = t => left + (right - left) * t;
    const up = t => top + (low - top) * t;
    assert.deepEqual([...new Set(pops.map(pop => `${pop.x},${pop.y}`))], [`${at(0.1)},${up(0.2)}`]);
    const gaps = timers.filter(timer => timer.ms === 90 || timer.ms === 180 || timer.ms === 270);
    assert.equal(gaps.length, 3);
    gaps.forEach(timer => timer.fn());
    const spots = [...new Set(pops.map(pop => `${pop.x},${pop.y}`))];
    assert.deepEqual(spots, [
      `${at(0.1)},${up(0.2)}`,
      `${at(0.8)},${up(0.7)}`,
      `${at(0.3)},${up(0.9)}`,
      `${at(0.6)},${up(0.4)}`,
    ]);
    assert.ok(spots.every(spot => {
      const [x, y] = spot.split(',').map(Number);
      return x >= left && x <= right && y >= top && y <= low;
    }));
    assert.ok(new Set(spots.map(spot => spot.split(',')[1])).size > 1);
  } finally {
    Math.random = previous;
  }
});

function dyingBoss(Unit, scene, extras = {}) {
  return Object.assign(Object.create(Unit.prototype), {
    scene,
    active: true,
    outOfCombat: true,
    x: 400,
    y: 360,
    scaleX: 1,
    scaleY: 1,
    originX: 0.5,
    originY: 0.5,
    texture: { key: 'live' },
    recoil: {},
    nextRumble: { x: 0, y: 0 },
    gun: { active: true, setVisible() {} },
    track: { active: true, setVisible() {} },
    rollers: [],
    wheels: [],
    rutRibbon: [],
    getBounds: () => ({ x: 300, y: 280, width: 200, height: 80, bottom: 360 }),
    ...extras,
  });
}

test('гибель тяжёлого танка, дрономатки и БТР пускает серию хлопков по корпусу', () => {
  for (const Unit of [HeavyTank, Btr, DroneCarrier]) {
    const { scene, timers, pops } = blastScene();
    const unit = dyingBoss(Unit, scene);
    unit.onDie(true);
    assert.equal(Unit.deathBlasts, 4);
    assert.ok(pops.length > 0, Unit.name);
    const gaps = timers.filter(timer => timer.ms === 90 || timer.ms === 180 || timer.ms === 270);
    assert.equal(gaps.length, 3, Unit.name);
  }
});

test('живой уход с поля серию хлопков не пускает', () => {
  for (const Unit of [HeavyTank, Btr, DroneCarrier]) {
    const { scene, timers, pops } = blastScene();
    dyingBoss(Unit, scene).onDie(false);
    assert.equal(pops.length, 0, Unit.name);
    assert.equal(timers.filter(timer => timer.ms === 90).length, 0, Unit.name);
  }
});

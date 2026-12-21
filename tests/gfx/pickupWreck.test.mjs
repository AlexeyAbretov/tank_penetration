// Пиксели остова и очистка недостроенных текстур без браузера и запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { cutPickupWreck } = await load('./src/entities/enemies/pickup/pickupWreck.ts');
const { PickupTruck } = await load('./src/entities/enemies/pickup/PickupTruck.ts');
const { RocketBuggy } = await load('./src/entities/enemies/RocketBuggy.ts');
const { frame } = PickupTruck;

class Canvas {
  getContext() {
    return {
      drawImage: source => { this.data = source.data.slice(); },
      getImageData: () => ({ data: this.data ?? new Uint8ClampedArray(this.width * this.height * 4) }),
      putImageData: image => { this.data = image.data; },
    };
  }
}

function setup(t, vehicle = PickupTruck, failAt) {
  const { corpseKey, frame } = vehicle;
  const source = new Canvas();
  source.width = frame.w;
  source.height = frame.h;
  source.data = new Uint8ClampedArray(frame.w * frame.h * 4);
  const parts = new Map();
  const textures = {
    exists: key => key === corpseKey || parts.has(key),
    get: () => ({ getSourceImage: () => source }),
    addCanvas(key, canvas) {
      if (parts.size === failAt) return null;
      parts.set(key, canvas);
      return { setFilter() {} };
    },
    remove: key => parts.delete(key),
  };
  globalThis.HTMLImageElement = class {};
  globalThis.HTMLCanvasElement = Canvas;
  globalThis.document = { createElement: () => new Canvas() };
  t.after(() => {
    delete globalThis.HTMLImageElement;
    delete globalThis.HTMLCanvasElement;
    delete globalThis.document;
  });
  const scene = { textures };
  const cut = vehicle === RocketBuggy
    ? () => RocketBuggy.cutApart(scene)
    : () => cutPickupWreck(scene, corpseKey, frame);
  return { source, parts, cut, scene };
}

test('шов отделяет корму, пулемёт и колёса не входят в контур кузова', t => {
  const { source, parts, cut } = setup(t);
  const points = [[76, 48], [77, 48], [56, 60], [57, 60], [14, 59], [118, 68]];
  points.forEach(([x, y], i) => source.data.set([i + 1, 0, 0, 255], (y * frame.w + x) * 4));
  const { frontKey, rearKey, layKey, wheelKeys, frontHull, rearHull } = cut();
  assert.deepEqual(frontHull, [{ x: 76, y: 48 }, { x: 56, y: 60 }]);
  assert.deepEqual(rearHull, [{ x: 77, y: 48 }]);
  const colors = key => Array.from(parts.get(key).data).filter((v, i) => i % 4 === 0 && v);
  assert.deepEqual([frontKey, rearKey, layKey, ...wheelKeys].map(colors), [[1, 3], [2], [4], [5], [6]]);
  assert.equal(parts.size, 5);
  cut();
  assert.equal(parts.size, 10);
});

test('багги отделяет круглые шины и строит контур до шва за кабиной', t => {
  const { source, parts, cut } = setup(t, RocketBuggy);
  const points = [[24, 53], [107, 53], [107, 89], [70, 60], [108, 53], [24, 71], [133, 89]];
  points.forEach(([x, y], i) => source.data.set([i + 1, 0, 0, 255], (y * source.width + x) * 4));
  const { frontKey, rearKey, wheelKeys, frontHull, rearHull } = cut();
  assert.deepEqual(frontHull, [{ x: 24, y: 53 }, { x: 107, y: 53 }, { x: 107, y: 89 }]);
  assert.deepEqual(rearHull, [{ x: 108, y: 53 }]);
  assert.equal(parts.get(frontKey).data[(60 * 108 + 70) * 4], 4);
  assert.equal(parts.get(rearKey).data[(53 * 160 + 108) * 4], 5);
  assert.equal(parts.get(wheelKeys[0]).data[18 * 37 * 4], 6);
  assert.equal(parts.get(wheelKeys[1]).data[(36 * 37 + 18) * 4], 7);
});

for (const vehicle of [PickupTruck, RocketBuggy]) {
  test(`${vehicle.name} удаляет недостроенные текстуры при сбое`, t => {
    const { parts, cut } = setup(t, vehicle, 3);
    assert.equal(cut(), null);
    assert.equal(parts.size, 0);
  });

  test(`${vehicle.name} оставляет кадр другого размера целым`, t => {
    const { source, parts, cut } = setup(t, vehicle);
    source.width -= 1;
    assert.equal(cut(), null);
    assert.equal(parts.size, 0);
  });
}

test('два багги независимо убирают свои обломки, твины и текстуры', t => {
  const { source, parts, cut, scene } = setup(t, RocketBuggy);
  source.data.set([1, 0, 0, 255], (89 * source.width + 48) * 4);
  const tweens = new Set();
  const pieces = [];
  function piece(x, y, key) {
    const object = {
      x, y, key, active: true,
      setDepth() { return this; }, setScale() {}, setOrigin() {}, add() {},
      destroy() { this.active = false; },
    };
    pieces.push(object);
    return object;
  }
  Object.assign(scene, {
    add: { existing() {}, rectangle: pieceBar, image: piece, container: piece },
    physics: { add: { existing() {} } }, time: {}, registry: new Map(),
    tweens: {
      add: tween => tweens.add(tween),
      killTweensOf: target => {
        for (const tween of tweens) if (tween.targets === target) tweens.delete(tween);
      },
    },
  });
  function pieceBar() {
    return { setDepth() { return this; }, setOrigin() { return this; }, destroy() {} };
  }
  function spawn(smoke) {
    const buggy = new RocketBuggy(scene, 300, 200, 1, {}, {});
    Object.assign(buggy, { scaleX: 1, scaleY: 1, originX: 0.5, smoke });
    buggy.spawnApart(cut());
    return buggy;
  }
  const smoke = {
    active: true, destroy() {},
    setPosition(x, y) { this.position = [Math.round(x), Math.round(y)]; },
  };
  const first = spawn(smoke);
  const second = spawn();
  assert.equal(parts.size, 8);
  assert.equal(tweens.size, 12);
  assert.deepEqual(pieces.slice(0, 6).map(p => [p.x, p.y]),
    [[328, 160], [0, 0], [328, 160], [0, 0], [262, 163], [353, 163]]);
  // При повороте на четверть оборота край в 60 пикселях от шва упирается в землю.
  const [tilt] = tweens;
  tilt.targets.rotation = -Math.PI / 2;
  tilt.onUpdate();
  assert.equal(tilt.targets.y, 140);
  assert.deepEqual(smoke.position, [321, 205]);
  first.emit('destroy');
  assert.equal(tweens.size, 6);
  assert.equal(parts.size, 4);
  pieces.forEach((p, i) => {
    assert.equal(p.active, i >= 6);
    if (p.key) assert.equal(parts.has(p.key), p.active);
  });
  second.emit('destroy');
  assert.equal(parts.size, 0);
  assert.equal(tweens.size, 0);
  assert.ok(pieces.every(p => !p.active));
});

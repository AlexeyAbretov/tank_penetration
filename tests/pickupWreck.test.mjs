// Пиксели остова и очистка недостроенных текстур без браузера и запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from './load.mjs';

const { cutPickupWreck } = await load('./src/entities/enemies/pickup/pickupWreck.ts');
const { corpseKey, frame } = (await load('./src/entities/enemies/pickup/PickupTruck.ts')).PickupTruck;

class Canvas {
  getContext() {
    return {
      drawImage: source => { this.data = source.data.slice(); },
      getImageData: () => ({ data: this.data ?? new Uint8ClampedArray(this.width * this.height * 4) }),
      putImageData: image => { this.data = image.data; },
    };
  }
}

function setup(t, failAt) {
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
  return { source, parts, cut: () => cutPickupWreck({ textures }, corpseKey, frame) };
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

test('при сбое создания текстуры уже созданные обломки удаляются', t => {
  const { parts, cut } = setup(t, 3);
  assert.equal(cut(), null);
  assert.equal(parts.size, 0);
});

test('кадр другого размера остаётся целым', t => {
  const { source, parts, cut } = setup(t);
  source.width -= 1;
  assert.equal(cut(), null);
  assert.equal(parts.size, 0);
});

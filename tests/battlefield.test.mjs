// Проверяем раскладку по настоящим размерам PNG без запуска клиента.
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';
import { load } from './load.mjs';

const { createBattlefield, preloadBattlefield } = await load('./src/gfx/battlefield.ts');
const { craterImages } = await load('./src/gfx/craters.ts');

function frame(path) {
  const data = readFileSync(`public/${path}`);
  return { width: data.readUInt32BE(16), height: data.readUInt32BE(20) };
}

test('При расширении растёт только луг, при сужении лишние полосы удаляются', () => {
  const frames = new Map();
  const visible = new Set();
  const scene = {
    load: { image: (key, path) => frames.set(key, frame(path)) },
    textures: { getFrame: key => frames.get(key) },
    add: {
      image(x, y, key) {
        const image = {
          x, y, key, ...frames.get(key),
          setOrigin(value) { assert.equal(value, 0); return this; },
          setDepth(value) { assert.ok(value < 0); return this; },
          destroy() { visible.delete(this); },
        };
        visible.add(image);
        return image;
      },
    },
  };
  preloadBattlefield(scene);
  const field = createBattlefield(scene, 1280);
  const [base] = visible;
  assert.equal(base.width, 1280);
  const layout = () => Array.from(visible, img => [img.key, img.x, img.y, img.height]);
  const start = [['battlefield', 0, 0, 720]];
  assert.deepEqual(layout(), start);
  field.resize(1680);
  const wide = [...start, ['meadow', 1280, 0, 720]];
  assert.deepEqual(layout(), wide);
  const edge = 1280 + frames.get('meadow').width;
  field.resize(edge);
  assert.deepEqual(layout(), wide);
  field.resize(edge + 1);
  assert.deepEqual(layout(), [...wide, ['meadow', edge, 0, 720]]);
  field.resize(1280);
  assert.deepEqual(layout(), start);
  field.resize(1680);
  assert.deepEqual(layout(), wide);
  assert.ok(visible.has(base));
});

test('Кадры воронок сохраняют размеры для отступов и масштаба взрывов', () => {
  assert.deepEqual(Object.values(craterImages).map(frame), [
    { width: 193, height: 77 },
    { width: 243, height: 97 },
    { width: 193, height: 70 },
    { width: 194, height: 62 },
  ]);
});

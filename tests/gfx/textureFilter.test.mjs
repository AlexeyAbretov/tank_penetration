// Повтор того же фильтра не должен снова заливать текстуру.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { setTextureFilter } = await load('./src/gfx/textureFilter.ts');
const { placeCampfires, syncFlameStream, syncScorchedEarth } = await load('./src/gfx/flame.ts');
const { ensureCoinMark } = await load('./src/gfx/coinMark.ts');
const { nearest } = await load('./src/ui/hud/hudControls.ts');

function trackedTexture(scaleMode = 99) {
  const sources = [{ scaleMode }];
  let calls = 0;
  return {
    source: sources,
    dataSource: [],
    setFilter(mode) {
      calls += 1;
      for (const source of sources) {
        source.scaleMode = mode;
      }
    },
    calls: () => calls,
  };
}

function sprite() {
  return {
    isCropped: false,
    setOrigin() { return this; },
    setDepth() { return this; },
    play() {},
    setPosition() {},
    setRotation() {},
    setScale() {},
    setFrame() {},
    setCrop() {},
    destroy() {},
  };
}

function flameScene(texture) {
  const kids = [];
  return {
    textures: { exists: () => true, get: () => texture },
    anims: {
      exists: () => true,
      create() {},
      generateFrameNumbers: () => [{ key: 'flame-stream', frame: 0 }],
    },
    add: {
      sprite,
      container: () => ({
        get length() { return kids.length; },
        add(child) { kids.push(child); },
        getAt(index) { return kids[index]; },
        removeAll() { kids.length = 0; },
      }),
    },
  };
}

test('тот же фильтр ставится один раз, другой режим — снова', () => {
  const texture = trackedTexture();
  setTextureFilter(texture, 1);
  setTextureFilter(texture, 1);
  assert.equal(texture.calls(), 1);
  setTextureFilter(texture, 0);
  setTextureFilter(texture, 0);
  assert.equal(texture.calls(), 2);
});

test('если хотя бы один источник держит другой режим, фильтр ставится заново', () => {
  const texture = trackedTexture(1);
  texture.source.push({ scaleMode: 0 });
  setTextureFilter(texture, 1);
  assert.equal(texture.calls(), 1);
  assert.deepEqual(texture.source.map((source) => source.scaleMode), [1, 1]);
});

test('без списка источников фильтр по-прежнему ставится', () => {
  let calls = 0;
  const texture = { setFilter() { calls += 1; } };
  setTextureFilter(texture, 1);
  setTextureFilter(texture, 1);
  assert.equal(calls, 2);
});

test('струя, костёр и выжженная полоса не ставят фильтр повторно', () => {
  const stream = trackedTexture();
  const camp = trackedTexture();
  const scorch = trackedTexture();
  const textures = new Map([
    ['flame-stream', stream],
    ['flame-patch', camp],
    ['flame-scorch', scorch],
  ]);
  const scene = flameScene(stream);
  scene.textures.get = (key) => textures.get(key);
  syncFlameStream(scene, [], { x: 40, y: 300 }, 0, 100);
  syncFlameStream(scene, [], { x: 40, y: 300 }, 0, 100);
  placeCampfires(scene, [{ x: 80, y: 300 }]);
  placeCampfires(scene, [{ x: 90, y: 300 }]);
  const earth = scene.add.container();
  const points = [{ x: 40, y: 300 }, { x: 80, y: 300 }];
  syncScorchedEarth(scene, earth, points);
  syncScorchedEarth(scene, earth, points);
  assert.equal(stream.calls(), 1);
  assert.equal(camp.calls(), 1);
  assert.equal(scorch.calls(), 1);
});

test('повторный прогрев знака и иконки HUD не ставит фильтр ещё раз', () => {
  const coin = trackedTexture();
  const icon = trackedTexture();
  ensureCoinMark({ textures: { exists: () => true, get: () => coin } });
  ensureCoinMark({ textures: { exists: () => true, get: () => coin } });
  nearest({ textures: { exists: () => true, get: () => icon } }, 'ability-icon');
  nearest({ textures: { exists: () => true, get: () => icon } }, 'ability-icon');
  assert.equal(coin.calls(), 1);
  assert.equal(icon.calls(), 1);
});

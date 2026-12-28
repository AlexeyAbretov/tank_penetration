// Очаги остова босса: на каждой точке пламя и дым, снятие гасит оба.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { wreckBurnAt, wreckFociAt, wreckSeatAt } = await load('./src/gfx/wreckBurn.ts');
const { HeavyTank } = await load('./src/entities/enemies/HeavyTank.ts');
const { Btr } = await load('./src/entities/enemies/Btr.ts');
const { Howitzer } = await load('./src/entities/enemies/Howitzer.ts');
const { DroneCarrier } = await load('./src/entities/enemies/DroneCarrier.ts');

function burnScene() {
  const keys = new Set();
  const emitters = [];
  const scene = {
    textures: {
      exists: key => keys.has(key),
    },
    add: {
      graphics() {
        return {
          fillStyle() {},
          fillCircle() {},
          generateTexture(key) { keys.add(key); },
          destroy() {},
        };
      },
      particles(x, y, key) {
        const emitter = {
          active: true,
          scene: true,
          x,
          y,
          key,
          depth: 0,
          setDepth(depth) {
            emitter.depth = depth;
            return emitter;
          },
          destroy() {
            emitter.active = false;
            emitter.scene = false;
          },
        };
        emitters.push(emitter);
        return emitter;
      },
    },
  };
  return { scene, emitters, keys };
}

test('каждый очаг даёт пламя и столб дыма', () => {
  const { scene, emitters, keys } = burnScene();
  const burn = wreckBurnAt(scene, [
    { x: 10, y: 20, power: 1 },
    { x: 40, y: 24, power: 0.8 },
    { x: 70, y: 22, power: 0.85 },
  ], 1.4, 12);
  assert.equal(emitters.filter(item => item.key === 'flame-puff').length, 3);
  assert.equal(emitters.filter(item => item.key === 'smoke-puff').length, 3);
  assert.ok(keys.has('flame-puff'));
  assert.ok(keys.has('smoke-puff'));
  assert.deepEqual(
    emitters.filter(item => item.key === 'flame-puff').map(item => [item.x, item.y]),
    [[10, 20], [40, 24], [70, 22]],
  );
  burn.destroy();
  assert.equal(emitters.every(item => item.active === false), true);
});

test('точка кадра остова переводится опорой остова', () => {
  const at = wreckSeatAt(400, 360, 1.4, 1.4, HeavyTank.frame, HeavyTank.wreckFit, HeavyTank.wreckFoci[0]);
  assert.equal(
    at.x,
    400 + (HeavyTank.wreckFoci[0].x - HeavyTank.wreckFit.originX * HeavyTank.frame.w) * 1.4,
  );
  assert.equal(
    at.y,
    360 + (HeavyTank.wreckFoci[0].y - HeavyTank.wreckFit.originY * HeavyTank.frame.h) * 1.4,
  );
});

test('у каждого босса техники три очага на остове', () => {
  for (const Unit of [HeavyTank, Btr, Howitzer, DroneCarrier]) {
    assert.equal(Unit.wreckFoci.length, 3, Unit.name);
    const foci = wreckFociAt(0, 0, 1, 1, Unit.frame, Unit.wreckFit, Unit.wreckFoci);
    assert.equal(foci.length, 3, Unit.name);
    assert.equal(new Set(foci.map(focus => `${focus.x},${focus.y}`)).size, 3, Unit.name);
  }
});

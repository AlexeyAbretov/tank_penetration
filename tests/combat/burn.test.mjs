// Жизнь горящих целей и очистка огня с дымом без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { BurnSystem } = await load('./src/systems/combat/BurnSystem.ts');
const { burnContour } = await load('./src/gfx/BurnEffect.ts');
const { readFileSync } = await import('node:fs');
const { inflateSync } = await import('node:zlib');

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

function howitzerPixels() {
  const buf = readFileSync('public/assets/enemies/howitzer/howitzer.png');
  const width = buf.readUInt32BE(16);
  const height = buf.readUInt32BE(20);
  const chunks = [];
  for (let off = 8; off < buf.length; ) {
    const len = buf.readUInt32BE(off);
    if (buf.toString('ascii', off + 4, off + 8) === 'IDAT') {
      chunks.push(buf.subarray(off + 8, off + 8 + len));
    }
    off += 12 + len;
  }
  const raw = inflateSync(Buffer.concat(chunks));
  const stride = width * 4;
  const data = new Uint8ClampedArray(width * height * 4);
  let src = 0;
  let prev = Buffer.alloc(stride);
  for (let y = 0; y < height; y += 1) {
    const filter = raw[src];
    src += 1;
    const row = Buffer.from(raw.subarray(src, src + stride));
    src += stride;
    for (let i = 0; i < stride; i += 1) {
      const a = i >= 4 ? row[i - 4] : 0;
      const b = prev[i];
      const c = i >= 4 ? prev[i - 4] : 0;
      if (filter === 1) row[i] = (row[i] + a) & 255;
      else if (filter === 2) row[i] = (row[i] + b) & 255;
      else if (filter === 3) row[i] = (row[i] + Math.floor((a + b) / 2)) & 255;
      else if (filter === 4) {
        const pa = Math.abs(b - c);
        const pb = Math.abs(a - c);
        const pc = Math.abs(a + b - 2 * c);
        row[i] = (row[i] + (pa <= pb && pa <= pc ? a : pb <= pc ? b : c)) & 255;
      }
    }
    data.set(row, y * stride);
    prev = row;
  }
  return { data, width, height };
}

test('огонь САУ распределяется по башне и корпусу, капот взял бы конец ствола', () => {
  assert.match(readFileSync('src/entities/enemies/Howitzer.ts', 'utf8'), /flameSeat = 'hull'/);
  const pixels = howitzerPixels();
  const hood = burnContour(pixels, 'hood');
  const hull = burnContour(pixels, 'hull');
  assert.ok(hood.every((point) => point.y <= 20));
  assert.ok(hull.some((point) => point.y >= 54 && point.y <= 66 && point.x >= 140));
  assert.ok(hull.some((point) => point.y >= 75 && point.x < 140));
  assert.ok(hull.every((point) => point.y >= 54));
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

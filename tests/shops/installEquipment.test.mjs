// Порядок слоёв танка после установки огнемёта: ствол поверх корпуса, РСЗО сверху.
import assert from 'node:assert/strict';
import test from 'node:test';
import EventEmitter from 'eventemitter3';
import { load } from '../load.mjs';

const { Tank } = await load('./src/entities/tank/Tank.ts');
const { installEquipment } = await load('./src/shops/wave/installEquipment.ts');
const { WavePurchases } = await load('./src/shops/wave/WavePurchases.ts');

function image(key) {
  const node = {
    texture: { key },
    setOrigin() { return node; },
    setPosition() { return node; },
    setVisible() { return node; },
    destroy() {},
  };
  return node;
}

function fieldScene() {
  const events = new EventEmitter();
  const texture = {
    get: () => ({ width: 4096 }),
    source: [{ scaleMode: 0 }],
    setFilter() {},
  };
  return {
    events,
    textures: {
      exists: () => true,
      get: () => texture,
      remove() {},
    },
    add: {
      image(_x, _y, key) { return image(key); },
      container(x, y) {
        return new (class {
          constructor() {
            this.list = [];
            this.x = x;
            this.y = y;
          }
          add(child) {
            const kids = Array.isArray(child) ? child : [child];
            this.list.push(...kids);
            return this;
          }
          setPosition(nextX, nextY) {
            this.x = nextX;
            this.y = nextY;
            return this;
          }
          setRotation(angle) {
            this.rotation = angle;
            return this;
          }
        })();
      },
      existing() {},
      particles() {
        return { setPosition() {}, destroy() {}, setDepth() {} };
      },
    },
  };
}

function layerOf(tank, key) {
  return tank.list.find((child) => child.list?.some((part) => part.texture?.key === key));
}

function assertBarrelAboveFlame(tank, shop) {
  const barrel = layerOf(tank, 'tank-gun');
  const aim = layerOf(tank, 'tank-turret');
  const flameAt = tank.list.indexOf(shop.flame);
  assert.ok(barrel, 'слой ствола');
  assert.ok(aim, 'слой башни');
  assert.ok(tank.list.indexOf(aim) < flameAt, 'башня под огнемётом');
  assert.ok(tank.list.indexOf(barrel) > flameAt, 'ствол поверх огнемёта');
  if (shop.salvo) {
    assert.ok(tank.list.indexOf(shop.salvo) > tank.list.indexOf(barrel), 'РСЗО поверх ствола');
  }
}

test('огнемёт не закрывает ствол, РСЗО остаётся сверху при любом порядке покупки', () => {
  const scene = fieldScene();
  const tank = new Tank(scene, 120, 400);
  const shop = new WavePurchases();

  installEquipment(scene, tank, shop, 'salvoOwned');
  installEquipment(scene, tank, shop, 'flameOwned');
  assertBarrelAboveFlame(tank, shop);

  const later = new Tank(fieldScene(), 120, 400);
  const laterShop = new WavePurchases();
  installEquipment(scene, later, laterShop, 'flameOwned');
  installEquipment(scene, later, laterShop, 'salvoOwned');
  assertBarrelAboveFlame(later, laterShop);
});

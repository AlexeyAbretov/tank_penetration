// Порядок слоёв танка после установки огнемёта: ствол поверх корпуса, РСЗО сверху.
import assert from 'node:assert/strict';
import test from 'node:test';
import { fieldScene } from '../tankScene.mjs';
import { load } from '../load.mjs';

const { Tank } = await load('./src/entities/tank/Tank.ts');
const { installEquipment } = await load('./src/shops/wave/installEquipment.ts');
const { WavePurchases } = await load('./src/shops/wave/WavePurchases.ts');

function layerOf(tank, key) {
  return tank.list.find((child) => child.list?.some((part) => part.texture?.key === key));
}

function assertBarrelAboveFlame(tank, shop) {
  const barrel = layerOf(tank, 'tank-double-shot-barrel');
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
  tank.setLook(['crit', 'doubleShot']);
  assertBarrelAboveFlame(tank, shop);

  const later = new Tank(fieldScene(), 120, 400);
  later.setLook(['doubleShot']);
  const laterShop = new WavePurchases();
  installEquipment(scene, later, laterShop, 'flameOwned');
  installEquipment(scene, later, laterShop, 'salvoOwned');
  assertBarrelAboveFlame(later, laterShop);
});

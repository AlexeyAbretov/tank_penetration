// Координаты дула и окна гильзы на поле. Поворот считает gfx/weaponOffset, враг задаёт крепление и отдачу.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { GunnerInfantry } = await load('./src/entities/enemies/GunnerInfantry.ts');
const { RocketInfantry } = await load('./src/entities/enemies/RocketInfantry.ts');
const { SuperSoldier } = await load('./src/entities/enemies/SuperSoldier.ts');
const { PickupTruck } = await load('./src/entities/enemies/pickup/PickupTruck.ts');

function checkPoint({ x, y }, [expectedX, expectedY]) {
  assert.ok(Math.abs(x - expectedX) < 1e-6, `x: ${x} ≈ ${expectedX}`);
  assert.ok(Math.abs(y - expectedY) < 1e-6, `y: ${y} ≈ ${expectedY}`);
}

function checkWeapon(enemy, samples) {
  test(`${enemy.name}: положение дула и окна выброса при повороте и отдаче`, () => {
    for (const [scale, aim, firing, muzzle, casing] of samples) {
      const recoil = firing ? enemy.recoilKick : { x: 0, climb: 0 };
      const args = [400, 320, scale, aim, recoil];
      const shot = enemy.muzzleAt(...args);
      checkPoint(shot, muzzle);
      assert.ok(Math.abs(shot.angle - (aim < 0 ? aim + Math.PI : aim - Math.PI)) < 1e-10);
      if (casing) checkPoint(enemy.casingAt(...args), casing);
    }
  });
}

checkWeapon(GunnerInfantry, [
  [1, 0, false, [340.5, 276], [385.5, 273]],
  [0.75, -0.4, false, [358.838449, 304.085730], [389.048066, 288.870473]],
  [0.75, -0.4, true, [362.292428, 302.625411], [394.106248, 291.136033]],
  [1.2, 0.3, true, [337.467397, 248.227603], [388.242138, 266.959547]],
]);

checkWeapon(RocketInfantry, [
  [1, 0, false, [380, 276]],
  [0.75, -0.4, false, [385.315809, 296.057934]],
  [0.75, -0.4, true, [390.842175, 293.721424]],
  [1.2, 0.3, true, [388.552238, 259.666248]],
]);

checkWeapon(SuperSoldier, [
  [1, 0, false, [330.5, 251], [380.5, 241]],
  [0.75, -0.4, false, [358.219756, 290.782283], [389.838906, 269.271138]],
  [0.75, -0.4, true, [361.673735, 289.321965], [394.127809, 269.092455]],
  [1.2, 0.3, true, [319.935451, 209.230229], [380.502577, 217.926399]],
]);

// У пикапа отдача сдвигает окно выброса, а точка выстрела остаётся на линии прицела.
checkWeapon(PickupTruck, [
  [1, 0, false, [386.5, 265], [432.5, 261]],
  [0.75, -0.4, false, [393.194396, 296.625093], [423.802745, 280.426978]],
  [0.75, -0.4, true, [393.194396, 296.625093], [426.589308, 278.806259]],
  [1.2, 0.3, true, [387.423993, 232.421517], [446.657667, 245.037513]],
]);

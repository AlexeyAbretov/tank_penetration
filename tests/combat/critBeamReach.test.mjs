// Луч крита укорачивается до передней грани первой фигуры. Цель выстрела он не выбирает.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { critBeamReach, critBeamFieldReach } = await load('./src/systems/combat/critBeamReach.ts');

const close = (actual, expected) => {
  assert.ok(Math.abs(actual - expected) < 1e-9, `${actual} != ${expected}`);
};

test('без фигуры на линии луч остаётся полной длины', () => {
  assert.equal(critBeamReach(0, 0, 0, 400, []), 400);
  assert.equal(critBeamReach(0, 0, 0, 400, [
    { target: 'мимо', left: 80, top: 40, right: 120, bottom: 80 },
  ]), 400);
});

test('прямоугольник на линии обрезает луч у ближней грани', () => {
  close(critBeamReach(0, 10, 0, 400, [
    { target: 'дальний', left: 220, top: 0, right: 260, bottom: 20 },
    { target: 'ближний', left: 100, top: 0, right: 140, bottom: 20 },
  ]), 100);
});

test('круг на линии обрезает луч у ближнего края', () => {
  close(critBeamReach(0, 0, 0, 400, [
    { target: 'дрон', x: 150, y: 0, radius: 18 },
  ]), 132);
});

test('составная фигура берёт первую задетую часть', () => {
  close(critBeamReach(0, 0, 0, 400, [
    {
      target: 'штурмовик',
      rects: [
        { left: 90, top: -8, right: 110, bottom: 8 },
        { left: 70, top: -20, right: 85, bottom: -10 },
      ],
    },
  ]), 90);
});

test('старт внутри фигуры даёт нулевую длину', () => {
  assert.equal(critBeamReach(50, 10, 0, 400, [
    { target: 'внутри', left: 40, top: 0, right: 80, bottom: 20 },
  ]), 0);
});

test('фигура дальше полной длины луч не трогает', () => {
  assert.equal(critBeamReach(0, 0, 0, 400, [
    { target: 'далеко', left: 420, top: -10, right: 460, bottom: 10 },
  ]), 400);
});

test('до края поля луч идёт до первой границы по курсу', () => {
  close(critBeamFieldReach(100, 360, 0, 0, 1280, 0, 638), 1180);
  close(critBeamFieldReach(100, 100, -Math.PI / 2, 0, 1280, 0, 638), 100);
  close(critBeamFieldReach(100, 500, Math.PI / 2, 0, 1280, 0, 638), 138);
  assert.equal(critBeamFieldReach(1280, 360, 0, 0, 1280, 0, 638), 0);
});

test('враг ближе края поля обрезает луч раньше границы', () => {
  const field = critBeamFieldReach(0, 10, 0, 0, 1280, 0, 638);
  close(critBeamReach(0, 10, 0, field, [
    { target: 'ближний', left: 100, top: 0, right: 140, bottom: 20 },
  ]), 100);
});

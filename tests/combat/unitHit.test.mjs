// Фигура попадания врага: корпус, круг, взрыв и видимость на поле без запуска Phaser.
import assert from 'node:assert/strict';
import test from 'node:test';
import { load } from '../load.mjs';

const { EnemyUnit } = await load('./tests/gameFixture.mjs');
const {
  blastReaches,
  hitAlong,
  hullGapX,
  hullOverlapsStrip,
  hullSpanX,
  inBlast,
  onScreen,
  projectileStep,
  unitHitbox,
} = await load('./src/systems/combat/unitHit.ts');
const { GAME } = await load('./src/gameConfig.ts');

function circleUnit({
  x = 100,
  y = 200,
  displayHeight = 100,
  displayWidth = 40,
  originX = 0.5,
  originY = 1,
  hitRadius = 18,
  active = true,
  outOfCombat = false,
  scaleX = 1,
  displayOriginX = 20,
  body = { offset: { x: 0 }, sourceWidth: 40 },
} = {}) {
  return Object.assign(Object.create(EnemyUnit.prototype), {
    x, y, displayHeight, displayWidth, originX, originY, hitRadius, active, outOfCombat,
    scaleX, displayOriginX, body,
    hitRect() { return null; },
  });
}

function hullUnit({
  x = 100,
  y = 200,
  scaleX = 1,
  displayOriginX = 20,
  offsetX = 10,
  sourceWidth = 40,
  rect = { left: 90, top: 160, right: 130, bottom: 200 },
} = {}) {
  return Object.assign(Object.create(EnemyUnit.prototype), {
    x, y, scaleX, displayOriginX, displayWidth: 40, displayHeight: 40, originX: 0.5, originY: 1,
    active: true, outOfCombat: false, hitRadius: 18,
    body: { offset: { x: offsetX }, sourceWidth },
    hitRect() { return rect; },
  });
}

test('прямоугольник фигуры задаёт ширину корпуса, круглая цель берёт setSize', () => {
  const unit = hullUnit();
  assert.deepEqual(hullSpanX(unit), { left: 90, right: 130 });
  assert.equal(hullGapX(unit, 90), 0);
  assert.equal(hullGapX(unit, 80), 10);
  assert.equal(hullGapX(unit, 140), 10);
  assert.equal(hullOverlapsStrip(unit, 120, 200), true);
  assert.equal(hullOverlapsStrip(unit, 131, 200), false);
  assert.deepEqual(hullSpanX(circleUnit()), { left: 80, right: 120 });
});

test('круглая цель даёт круг вокруг hitCenter, прямоугольная — корпус', () => {
  const circle = circleUnit();
  assert.deepEqual(unitHitbox(circle), {
    target: circle,
    x: 100,
    y: 200 - 100 * 0.42,
    radius: 18,
  });
  const hull = hullUnit();
  assert.deepEqual(unitHitbox(hull), {
    target: hull,
    left: 90,
    top: 160,
    right: 130,
    bottom: 200,
  });
});

test('взрыв круглой цели достаёт ноги и торс по зазору корпуса', () => {
  const unit = circleUnit();
  // Ноги на y=200, корпус по X от 80 до 120. Радиус 10 достаёт ноги у центра и не достаёт точку за корпусом.
  assert.equal(inBlast(unit, 100, 200, 10), true);
  assert.equal(inBlast(unit, 140, 200, 10), false);
});

test('осколки прямоугольной цели меряют ближайшую грань корпуса', () => {
  const unit = hullUnit();
  assert.equal(blastReaches(unit, 130, 180, 0), true);
  assert.equal(blastReaches(unit, 141, 180, 10), false);
  assert.equal(blastReaches(unit, 140, 180, 10), true);
});

test('пуля идёт к кругу hitCenter, снаряд к прямоугольнику корпуса', () => {
  const circle = circleUnit();
  const along = hitAlong({ x0: 0, y0: 158, x1: 200, y1: 158 }, circle, 18);
  assert.equal(along !== null && along > 0 && along < 1, true);
  const hull = hullUnit();
  assert.equal(hitAlong({ x0: 0, y0: 180, x1: 200, y1: 180 }, hull, 18), 0.45);
});

test('шаг снаряда берёт сдвиг тела, спрайт остаётся в начале кадра', () => {
  const step = projectileStep({
    x: 10,
    y: 20,
    body: {
      position: { x: 16, y: 28 },
      prevFrame: { x: 10, y: 20 },
    },
  });
  assert.deepEqual(step, { x0: 10, y0: 20, x1: 16, y1: 28 });
});

test('на экране живой, кто пересекает кадр; труп и ушедший за край не цель', () => {
  const visible = circleUnit({ x: 40, y: 200, displayWidth: 40, displayHeight: 100 });
  assert.equal(onScreen(visible), true);
  assert.equal(onScreen(circleUnit({ x: -40, displayWidth: 40 })), false);
  assert.equal(onScreen(circleUnit({ x: GAME.width + 40, displayWidth: 40 })), false);
  assert.equal(onScreen(circleUnit({ outOfCombat: true })), false);
});

test('пустой край картинки ещё не кадр, пока фигура не вошла', () => {
  const unit = hullUnit({
    x: GAME.width + 10,
    rect: { left: GAME.width + 4, top: 160, right: GAME.width + 40, bottom: 200 },
  });
  assert.equal(onScreen(unit), false);

  unit.hitRect = () => ({ left: GAME.width - 2, top: 160, right: GAME.width + 36, bottom: 200 });
  assert.equal(onScreen(unit), true);
});
